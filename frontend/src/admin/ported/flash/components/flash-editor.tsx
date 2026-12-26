import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bold,
  Code,
  FileText,
  Hash,
  List,
  SquareCode,
  TextQuote,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { listFlashTags, previewLink } from '@/admin/pw-api/flash'
import type { FlashNoteType } from '@/admin/pw-api/types'
import { uploadOss } from '@/admin/pw-api/oss'
import { useNoteLinkAutocomplete } from '@/admin/hooks/use-note-link-autocomplete'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { Switch } from '@/admin/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { detectTagQuery } from '../lib'

export interface FlashDraft {
  content: string
  noteType: FlashNoteType
  ragSync: '0' | '1'
}

interface FlashComposerProps {
  /** 页面模式决定的默认类型(闪念页=FLASH / 笔记页=NOTE) */
  defaultNoteType: FlashNoteType
  submitting?: boolean
  /** 返回 true 表示提交成功,编辑器清空内容 */
  onSubmit: (draft: FlashDraft) => Promise<boolean> | boolean
}

/**
 * Blinko 风格顶部速记编辑器:Markdown 快捷格式、#标签联想、
 * 粘贴图片自动传 OSS、粘贴 URL 生成链接卡片、单条「入库 RAG」开关。
 */
export function FlashComposer({
  defaultNoteType,
  submitting,
  onSubmit,
}: FlashComposerProps) {
  const [content, setContent] = useState('')
  const [noteType, setNoteType] = useState<FlashNoteType>(defaultNoteType)
  // 默认不入库 RAG,需要时逐条开启
  const [ragSync, setRagSync] = useState(false)
  const [tagQuery, setTagQuery] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const wiki = useNoteLinkAutocomplete({
    value: content,
    onValueChange: setContent,
    textareaRef,
  })

  const tagsQuery = useQuery({
    queryKey: ['flashTags'],
    queryFn: listFlashTags,
    staleTime: 60 * 1000,
  })

  // 自增高
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`
  }, [content])

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.currentTarget.value
    const caret = event.currentTarget.selectionStart ?? value.length
    setTagQuery(detectTagQuery(value, caret))
    wiki.handleChange(event)
  }

  const suggestions = (tagsQuery.data ?? [])
    .filter(
      (tag) =>
        tagQuery !== null &&
        tag.toLowerCase().startsWith(tagQuery.toLowerCase()) &&
        tag.toLowerCase() !== tagQuery.toLowerCase()
    )
    .slice(0, 8)

  const insertAtCursor = (text: string) => {
    wiki.close()
    const el = textareaRef.current
    if (!el) {
      setContent((prev) => prev + text)
      return
    }
    const { selectionStart, selectionEnd, value } = el
    const next = value.slice(0, selectionStart) + text + value.slice(selectionEnd)
    setContent(next)
    requestAnimationFrame(() => {
      el.focus()
      const caret = selectionStart + text.length
      el.setSelectionRange(caret, caret)
    })
  }

  const applyTag = (tag: string) => {
    wiki.close()
    const el = textareaRef.current
    if (!el) return
    const caret = el.selectionStart
    const before = content
      .slice(0, caret)
      .replace(/(^|\s)#([\p{L}\p{N}_-]*)$/u, `$1#${tag} `)
    const next = before + content.slice(caret)
    setContent(next)
    setTagQuery(null)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(before.length, before.length)
    })
  }

  /** 包裹选区(无选区时插入占位文本并选中) */
  const wrapSelection = (before: string, after: string, placeholder: string) => {
    wiki.close()
    const el = textareaRef.current
    if (!el) return
    const { selectionStart, selectionEnd, value } = el
    const selected = value.slice(selectionStart, selectionEnd) || placeholder
    const next =
      value.slice(0, selectionStart) +
      before +
      selected +
      after +
      value.slice(selectionEnd)
    setContent(next)
    requestAnimationFrame(() => {
      el.focus()
      const start = selectionStart + before.length
      el.setSelectionRange(start, start + selected.length)
    })
  }

  /** 逐行加前缀(列表/引用) */
  const prefixLines = (prefix: string) => {
    wiki.close()
    const el = textareaRef.current
    if (!el) return
    const { selectionStart, selectionEnd, value } = el
    const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
    const selected = value.slice(lineStart, selectionEnd) || '文本'
    const prefixed = selected
      .split('\n')
      .map((line) => (line.trim() ? `${prefix}${line}` : line))
      .join('\n')
    const next = value.slice(0, lineStart) + prefixed + value.slice(selectionEnd)
    setContent(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(lineStart, lineStart + prefixed.length)
    })
  }

  const handlePaste = async (
    event: React.ClipboardEvent<HTMLTextAreaElement>
  ) => {
    const images = Array.from(event.clipboardData.files).filter((file) =>
      file.type.startsWith('image/')
    )
    if (images.length > 0) {
      event.preventDefault()
      wiki.close()
      for (const file of images) {
        try {
          const oss = await uploadOss(file)
          insertAtCursor(`\n![](${oss.url})\n`)
          toast.success('图片已上传并插入')
        } catch {
          // 上传失败原因由请求拦截器统一提示
        }
      }
      return
    }

    const text = event.clipboardData.getData('text/plain').trim()
    if (text && /^https?:\/\/\S+$/.test(text)) {
      event.preventDefault()
      try {
        const previewData = await previewLink(text)
        insertAtCursor(`[${previewData.title || text}](${text})`)
        toast.success('已解析网页标题')
      } catch {
        insertAtCursor(text)
      }
    }
  }

  const handleSubmit = async () => {
    const trimmed = content.trim()
    if (!trimmed || submitting) return
    const ok = await onSubmit({
      content: trimmed,
      noteType,
      ragSync: ragSync ? '1' : '0',
    })
    if (ok) {
      setContent('')
      setTagQuery(null)
      wiki.close()
      // 回到默认:下一条仍默认不入库
      setRagSync(false)
      textareaRef.current?.focus()
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      void handleSubmit()
    }
  }

  return (
    <div className='relative rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors focus-within:border-zinc-400 dark:shadow-none dark:focus-within:border-[#3A3A42]'>
      <textarea
        ref={textareaRef}
        value={content}
        onChange={handleChange}
        onKeyDown={(event) => {
          if (wiki.handleKeyDown(event)) return
          handleKeyDown(event)
        }}
        onCompositionStart={wiki.handleCompositionStart}
        onCompositionEnd={wiki.handleCompositionEnd}
        onBlur={wiki.handleBlur}
        onPaste={(event) => void handlePaste(event)}
        placeholder={
          noteType === 'FLASH'
            ? '记录一条闪念… 支持 Markdown、#标签、[[ 引用笔记、粘贴图片与链接'
            : '撰写一篇笔记… 支持 Markdown、#标签、[[ 引用笔记、粘贴图片与链接'
        }
        rows={2}
        className='w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-7 outline-none placeholder:text-muted-foreground'
      />

      {tagQuery !== null && suggestions.length > 0 && (
        <div className='absolute bottom-full left-3 z-20 mb-2 w-56 overflow-hidden rounded-lg border border-border bg-popover shadow-md'>
          <p className='border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground'>
            标签联想
          </p>
          {suggestions.map((tag) => (
            <button
              key={tag}
              type='button'
              className='flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-sm hover:bg-accent'
              onMouseDown={(event) => {
                event.preventDefault()
                applyTag(tag)
              }}
            >
              <Hash className='size-3 text-muted-foreground' />
              {tag}
            </button>
          ))}
        </div>
      )}

      {wiki.popup}

      <div className='flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5 pt-1'>
        <div className='flex flex-wrap items-center gap-0.5'>
          <ToolButton
            label='加粗'
            onClick={() => wrapSelection('**', '**', '加粗文字')}
          >
            <Bold className='size-4' strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label='行内代码'
            onClick={() => wrapSelection('`', '`', 'code')}
          >
            <Code className='size-4' strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label='代码块'
            onClick={() => wrapSelection('\n```\n', '\n```\n', 'code')}
          >
            <SquareCode className='size-4' strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label='无序列表' onClick={() => prefixLines('- ')}>
            <List className='size-4' strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label='引用' onClick={() => prefixLines('> ')}>
            <TextQuote className='size-4' strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label='插入标签'
            onClick={() => {
              insertAtCursor('#')
              setTagQuery('')
              textareaRef.current?.focus()
            }}
          >
            <Hash className='size-4' strokeWidth={1.75} />
          </ToolButton>

          <span className='mx-1 h-5 w-px bg-border' aria-hidden='true' />

          <div className='flex items-center rounded-md border border-border p-0.5'>
            <button
              type='button'
              onClick={() => setNoteType('FLASH')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-xs transition-colors',
                noteType === 'FLASH'
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Zap className='size-3' />
              闪念
            </button>
            <button
              type='button'
              onClick={() => setNoteType('NOTE')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-0.5 text-xs transition-colors',
                noteType === 'NOTE'
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <FileText className='size-3' />
              笔记
            </button>
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <label className='ms-1.5 flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground'>
                入库 RAG
                <Switch
                  checked={ragSync}
                  onCheckedChange={setRagSync}
                  aria-label='入库 RAG'
                />
              </label>
            </TooltipTrigger>
            <TooltipContent side='top' className='max-w-56'>
              开启后该条将进入「闪念笔记」知识库空间并建立索引,主对话可直接检索引用
            </TooltipContent>
          </Tooltip>
        </div>

        <div className='flex items-center gap-2'>
          <kbd className='hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline'>
            ⌘↩
          </kbd>
          <Button
            type='button'
            size='sm'
            disabled={!content.trim() || submitting}
            onClick={() => void handleSubmit()}
            className='h-8 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {submitting ? '提交中…' : '记录'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          aria-label={label}
          onClick={onClick}
          className='size-7 rounded-md text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side='bottom'>{label}</TooltipContent>
    </Tooltip>
  )
}
