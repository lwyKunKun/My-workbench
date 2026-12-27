import { type ReactNode, useMemo, useRef, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import { Link2 } from 'lucide-react'
import type { LinkPreviewData } from '@/admin/pw-api/types'
import { remarkCitations } from '@/admin/pw-lib/markdown-citations'
import {
  parseNoteLinkHref,
  remarkNoteLinks,
} from '@/admin/pw-lib/remark-note-links'
import { cn } from '@/admin/pw-lib/utils'

type RemarkPlugins = NonNullable<
  React.ComponentProps<typeof ReactMarkdown>['remarkPlugins']
>
type RehypePlugins = NonNullable<
  React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']
>

/** GitHub README 常用 HTML:在默认安全 schema 上放开居中/宽高等展示属性 */
const readmeHtmlSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    div: [...(defaultSchema.attributes?.div ?? []), 'align'],
    p: [...(defaultSchema.attributes?.p ?? []), 'align'],
    img: [...(defaultSchema.attributes?.img ?? []), 'width', 'height', 'align'],
    table: [...(defaultSchema.attributes?.table ?? []), 'align', 'width'],
    td: [...(defaultSchema.attributes?.td ?? []), 'align', 'width', 'colspan', 'rowspan'],
    th: [...(defaultSchema.attributes?.th ?? []), 'align', 'width', 'colspan', 'rowspan'],
  },
}

/** Markdown 元素 → Tailwind 基础排版(代码块等宽 + 横向滚动,无语法高亮) */
const components: Components = {
  h1: ({ children, id }) => (
    <h1 id={id} className='mt-6 mb-3 border-b pb-2 text-xl font-semibold first:mt-0'>
      {children}
    </h1>
  ),
  h2: ({ children, id }) => (
    <h2 id={id} className='mt-6 mb-3 text-lg font-semibold'>
      {children}
    </h2>
  ),
  h3: ({ children, id }) => (
    <h3 id={id} className='mt-5 mb-2 text-base font-semibold'>
      {children}
    </h3>
  ),
  h4: ({ children, id }) => (
    <h4 id={id} className='mt-4 mb-2 text-sm font-semibold'>
      {children}
    </h4>
  ),
  h5: ({ children, id }) => (
    <h5 id={id} className='mt-4 mb-2 text-sm font-semibold'>
      {children}
    </h5>
  ),
  h6: ({ children, id }) => (
    <h6 id={id} className='mt-4 mb-2 text-xs font-semibold text-muted-foreground'>
      {children}
    </h6>
  ),
  p: ({ children, ...props }) => {
    // react-markdown 会把 HTML align 属性透传进来,React 类型未声明,手动取用
    const align = (props as unknown as { align?: 'left' | 'center' | 'right' | 'justify' })
      .align
    return (
      <p
        style={align ? { textAlign: align } : undefined}
        className='my-3 leading-7 first:mt-0'
      >
        {children}
      </p>
    )
  },
  a: ({ children, href }) => (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='font-medium text-primary underline underline-offset-4'
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className='my-3 list-disc space-y-1 pl-6 marker:text-muted-foreground'>
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className='my-3 list-decimal space-y-1 pl-6 marker:text-muted-foreground'>
      {children}
    </ol>
  ),
  li: ({ children }) => <li className='leading-7'>{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className='my-3 border-l-2 pl-4 text-muted-foreground [&>p]:my-1'>
      {children}
    </blockquote>
  ),
  hr: () => <hr className='my-6 border-border' />,
  table: ({ children }) => (
    <div className='my-3 overflow-x-auto'>
      <table className='w-full border-collapse text-sm'>{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className='bg-muted/50'>{children}</thead>,
  th: ({ children, colSpan, rowSpan, ...props }) => {
    const { align, width } = props as unknown as {
      align?: 'left' | 'center' | 'right' | 'justify'
      width?: string | number
    }
    return (
      <th
        colSpan={colSpan}
        rowSpan={rowSpan}
        style={{ textAlign: align, width }}
        className='border px-3 py-2 text-left font-medium whitespace-nowrap'
      >
        {children}
      </th>
    )
  },
  td: ({ children, colSpan, rowSpan, ...props }) => {
    const { align, width } = props as unknown as {
      align?: 'left' | 'center' | 'right' | 'justify'
      width?: string | number
    }
    return (
      <td
        colSpan={colSpan}
        rowSpan={rowSpan}
        style={{ textAlign: align, width }}
        className='border px-3 py-2 align-top'
      >
        {children}
      </td>
    )
  },
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  code: ({ children, className }) => (
    <code
      className={cn(
        'rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] break-words',
        className
      )}
    >
      {children}
    </code>
  ),
  input: ({ ...props }) => (
    <input
      {...props}
      type='checkbox'
      className='mt-1 mr-1.5 size-3.5 align-middle accent-primary'
    />
  ),
  img: ({ alt, src }) => (
    <img
      src={typeof src === 'string' ? src : undefined}
      alt={alt ?? ''}
      className='inline-block h-auto max-w-full align-middle'
      loading='lazy'
    />
  ),
}

/** 多行代码块:悬停时右上角出现复制按钮 */
function CodeBlock({ children }: { children?: ReactNode }) {
  const preRef = useRef<HTMLPreElement>(null)
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const text = preRef.current?.textContent ?? ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 剪贴板不可用时静默
    }
  }

  return (
    <div className='group/code relative my-3'>
      <pre
        ref={preRef}
        className='overflow-x-auto rounded-md border bg-muted/60 p-3 font-mono text-xs leading-6 [&_code]:rounded-none [&_code]:bg-transparent [&_code]:px-0 [&_code]:py-0 [&_code]:text-[1em] [&_code]:break-normal [&_code]:text-inherit'
      >
        {children}
      </pre>
      <button
        type='button'
        aria-label='复制代码'
        onClick={() => void handleCopy()}
        className='absolute top-2 right-2 rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/code:opacity-100'
      >
        {copied ? '已复制' : '复制'}
      </button>
    </div>
  )
}

/** 外链预览卡片(标题 + 摘要 + 域名,黑白灰描边) */
function LinkCard({
  href,
  preview,
  children,
}: {
  href: string
  preview: LinkPreviewData
  children?: ReactNode
}) {
  let host = href
  try {
    host = new URL(href).hostname
  } catch {
    // 非法 URL 保持原样
  }
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='my-2 block rounded-lg border border-border bg-muted/40 px-3 py-2 no-underline transition-colors hover:border-zinc-400 dark:hover:border-[#3A3A42]'
    >
      <span className='flex items-center gap-1.5 text-[13px] font-medium text-foreground'>
        <Link2
          className='size-3.5 shrink-0 text-muted-foreground'
          strokeWidth={1.75}
        />
        <span className='truncate'>{preview.title || children}</span>
      </span>
      {preview.description && (
        <span className='mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground'>
          {preview.description}
        </span>
      )}
      <span className='mt-1 block text-[11px] text-muted-foreground/70'>
        {host}
      </span>
    </a>
  )
}

export interface NoteLinkRefInfo {
  exists: boolean
  title?: string | null
}

function nodeText(children: ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children)
  }
  if (Array.isArray(children)) {
    return children.map((child) => nodeText(child)).join('')
  }
  return ''
}

/** 正文双链标签:优先展示最新标题;笔记失效时显示灰色删除线且不可点击 */
function NoteLinkChip({
  noteId,
  fallbackTitle,
  info,
  onOpen,
}: {
  noteId: number
  fallbackTitle: string
  info?: NoteLinkRefInfo
  onOpen?: (noteId: number) => void
}) {
  const latestTitle = info?.exists ? info.title?.trim() : undefined
  const title = latestTitle || fallbackTitle || '未命名笔记'
  const missing = info ? !info.exists : false
  const baseClassName =
    'inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 align-baseline text-[0.92em] leading-5 font-normal'

  if (missing) {
    return (
      <span
        title='原笔记已删除'
        className={cn(
          baseClassName,
          'border-border bg-muted/40 text-muted-foreground line-through decoration-muted-foreground/60'
        )}
      >
        <Link2 className='size-3 shrink-0' strokeWidth={1.75} />
        <span className='max-w-[24rem] truncate'>{title}</span>
      </span>
    )
  }

  const content = (
    <>
      <Link2
        className='size-3 shrink-0 text-muted-foreground'
        strokeWidth={1.75}
      />
      <span className='max-w-[24rem] truncate'>{title}</span>
    </>
  )
  const className = cn(
    baseClassName,
    'border-border bg-muted/40 text-foreground no-underline',
    onOpen &&
      'cursor-pointer transition-colors hover:border-zinc-400 hover:bg-accent dark:hover:border-[#3A3A42]'
  )

  if (!onOpen) {
    return (
      <span title={title} className={className}>
        {content}
      </span>
    )
  }
  return (
    <button
      type='button'
      title={`打开笔记：${title}`}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOpen(noteId)
      }}
      className={className}
    >
      {content}
    </button>
  )
}

interface MarkdownViewerProps {
  /** Markdown 源码 */
  content: string
  className?: string
  /** 正文 [n] 角标总数(与引用数组长度一致);0 表示不解析角标 */
  citationCount?: number
  /** 将 [n] 渲染为自定义角标(通常是 Hover 预览) */
  renderCitation?: (index: number) => ReactNode
  /** 外链预览数据(url → 标题/摘要),命中时 <a> 渲染为紧凑链接卡片 */
  linkPreviews?: Record<string, LinkPreviewData>
  /** 允许并安全渲染内联 HTML(GitHub README 等场景),同时为标题生成锚点 id */
  allowHtml?: boolean
  /** 相对地址解析(图片走 raw、链接走 blob),用于 README 中的 ./ 资源 */
  resolveUrl?: (url: string, kind: 'image' | 'link') => string
  /** 双链目标的最新标题与存在状态(传入即启用 [[note:id|title]] 解析) */
  noteRefs?: Record<number, NoteLinkRefInfo>
  /** 点击双链标签时的回调(不传时按静态标签展示) */
  onNoteLinkClick?: (noteId: number) => void
}

/**
 * Markdown 渲染组件(GFM 支持,基础排版),详情弹窗与编辑预览共用。
 * 传入 citationCount/renderCitation 时,正文中的 [n] 会转为引用角标;
 * 传入 linkPreviews 时,命中的外链渲染为预览卡片;
 * 传入 allowHtml 时渲染并消毒内联 HTML(GitHub README 常见 HTML 布局)。
 */
export function MarkdownViewer({
  content,
  className,
  citationCount = 0,
  renderCitation,
  linkPreviews,
  allowHtml = false,
  resolveUrl,
  noteRefs,
  onNoteLinkClick,
}: MarkdownViewerProps) {
  const enableNoteLinks = noteRefs !== undefined || onNoteLinkClick !== undefined
  const remarkPlugins = useMemo(() => {
    const plugins: RemarkPlugins = [remarkGfm]
    if (citationCount > 0) {
      plugins.push(
        remarkCitations(citationCount) as unknown as RemarkPlugins[number]
      )
    }
    if (enableNoteLinks) {
      plugins.push(remarkNoteLinks() as unknown as RemarkPlugins[number])
    }
    return plugins
  }, [citationCount, enableNoteLinks])

  const rehypePlugins = useMemo(() => {
    if (!allowHtml) return [] as RehypePlugins
    return [
      rehypeRaw,
      [rehypeSanitize, readmeHtmlSchema],
      rehypeSlug,
    ] as unknown as RehypePlugins
  }, [allowHtml])

  const resolvedComponents = useMemo<Components>(() => {
    return {
      ...components,
      a: ({ children, href }) => {
        const rawHref = href ?? ''
        const noteId = parseNoteLinkHref(rawHref)
        if (noteId != null) {
          return (
            <NoteLinkChip
              noteId={noteId}
              fallbackTitle={nodeText(children)}
              info={noteRefs?.[noteId]}
              onOpen={onNoteLinkClick}
            />
          )
        }
        const isHash = rawHref.startsWith('#')
        if (renderCitation && isHash && rawHref.startsWith('#citation-')) {
          const index = Number(rawHref.slice('#citation-'.length))
          if (Number.isInteger(index) && index > 0) {
            return <>{renderCitation(index)}</>
          }
        }
        const resolvedHref =
          resolveUrl && !isHash ? resolveUrl(rawHref, 'link') : rawHref
        const preview = rawHref ? linkPreviews?.[rawHref] : undefined
        if (preview && resolvedHref) {
          return (
            <LinkCard href={resolvedHref} preview={preview}>
              {children}
            </LinkCard>
          )
        }
        return (
          <a
            href={resolvedHref}
            target={isHash ? undefined : '_blank'}
            rel={isHash ? undefined : 'noopener noreferrer'}
            className='font-medium text-primary underline underline-offset-4'
          >
            {children}
          </a>
        )
      },
      img: ({ alt, src, width, height }) => {
        const rawSrc = typeof src === 'string' ? src : undefined
        const resolvedSrc =
          rawSrc && resolveUrl ? resolveUrl(rawSrc, 'image') : rawSrc
        return (
          <img
            src={resolvedSrc}
            alt={alt ?? ''}
            width={width}
            height={height}
            className='inline-block h-auto max-w-full align-middle'
            loading='lazy'
          />
        )
      },
    }
  }, [renderCitation, linkPreviews, resolveUrl, noteRefs, onNoteLinkClick])

  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={resolvedComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
