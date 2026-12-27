import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Loader2, RotateCw } from 'lucide-react'
import type { FullReport, ReportChapter } from '@/admin/pw-api/stock'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'

/** 与桌面端 ReportViewer 一致：财务数据与筹码面默认展开数据表格 */
const DATA_OPEN_BY_DEFAULT = new Set(['ch4_finance', 'ch5_chips'])

export const CHAPTER_STATE_LABELS: Record<string, string> = {
  pending: '待处理',
  fetching: '取数中',
  data_ok: '数据完成',
  data_failed: '数据失败',
  generating: '生成中',
  ok: '完成',
  comment_failed: '点评失败',
}

export function chapterStateLabel(state: string): string {
  return CHAPTER_STATE_LABELS[state] ?? state
}

export function canRetryChapter(ch: ReportChapter): boolean {
  return ch.state === 'comment_failed' || ch.state === 'data_failed'
}

/** 受控折叠区：支持默认展开且响应用户点击 */
function CollapsibleSection({
  summary,
  defaultOpen = false,
  children,
  muted = false,
}: {
  summary: ReactNode
  defaultOpen?: boolean
  children: ReactNode
  muted?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={
        muted
          ? 'mt-3 rounded-md border border-amber-200 bg-amber-50/40 px-3 py-2 text-xs dark:border-amber-900/40 dark:bg-amber-950/20'
          : 'mt-4 rounded-lg border border-border bg-muted/20 px-3 py-2'
      }
    >
      <summary className='flex cursor-pointer select-none items-center justify-between gap-2 text-xs font-medium text-muted-foreground'>
        <span>{summary}</span>
      </summary>
      <div className='mt-3'>{children}</div>
    </details>
  )
}

function stripEchoedHeadingLocal(md: string, title: string): string {
  const lines = (md || '').split('\n')
  while (lines.length && !lines[0].trim()) lines.shift()
  const match = lines[0]?.match(/^#{1,3}\s+(.+?)\s*$/)
  if (match && match[1].replace(/[《》\s]/g, '') === title.replace(/[《》\s]/g, '')) {
    lines.shift()
  }
  return lines.join('\n').trim()
}

export interface ReportViewerProps {
  report: FullReport
  cacheLabel?: string
  allowRetry?: boolean
  idPrefix?: string
  retryingKey?: string
  onRetry?: (chapterKey: string) => void
  actions?: ReactNode
}

/** AI 全维度报告阅读器：综合评估置顶 + 各章 AI 点评 + 折叠数据表 + 报告目录滚动跟随 */
export function ReportViewer({
  report,
  cacheLabel = '完整报告',
  allowRetry = false,
  idPrefix = 'report',
  retryingKey = '',
  onRetry,
  actions,
}: ReportViewerProps) {
  const navRef = useRef<HTMLElement | null>(null)
  const [activeKey, setActiveKey] = useState('')

  const summaryChapter = useMemo(
    () => report.chapters.find((c) => c.key.endsWith('_summary')) ?? null,
    [report.chapters]
  )
  const regularChapters = useMemo(
    () => report.chapters.filter((c) => !c.key.endsWith('_summary')),
    [report.chapters]
  )
  // 目录与正文顺序保持一致（综合评估在最前）
  const navChapters = useMemo(
    () => (summaryChapter ? [summaryChapter, ...regularChapters] : regularChapters),
    [summaryChapter, regularChapters]
  )

  const chapterDomId = (key: string) => `${idPrefix}-${key}`

  // 滚动侦测：正文滚动到哪一章，左侧目录高亮并跟随
  useEffect(() => {
    if (navChapters.length === 0 || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .sort((a, b) => a.offsetTop - b.offsetTop)
        if (visible.length === 0) return
        const id = visible[0].id
        const key = id.startsWith(`${idPrefix}-`) ? id.slice(idPrefix.length + 1) : id
        setActiveKey((prev) => (prev === key ? prev : key))
      },
      { rootMargin: '-72px 0px -55% 0px', threshold: 0 }
    )
    for (const ch of navChapters) {
      const el = document.getElementById(chapterDomId(ch.key))
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navChapters, idPrefix])

  const scrollToChapter = (key: string) => {
    setActiveKey(key)
    document.getElementById(chapterDomId(key))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const renderChapterBody = (ch: ReportChapter, isSummary: boolean) => {
    const comment = stripEchoedHeadingLocal(ch.comment_md || '', ch.title)
    const dataMd = (ch.data_md || '').trim()
    const warnings = (ch.data_warnings ?? []).map((w) => String(w).trim()).filter(Boolean)
    const retryable = allowRetry && canRetryChapter(ch) && !!onRetry

    return (
      <>
        {ch.error && (
          <div className='mb-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs text-destructive'>
            本章生成失败原因：{ch.error}
          </div>
        )}
        {comment ? (
          <div className={isSummary ? '' : 'rounded-lg bg-muted/25 px-4 py-2.5'}>
            <MarkdownViewer content={comment} />
          </div>
        ) : ch.state === 'generating' ? (
          <div className='flex items-center gap-2 text-sm text-muted-foreground'>
            <Loader2 className='size-4 animate-spin' />
            正在生成 AI 点评…
          </div>
        ) : (
          <p className='text-sm text-muted-foreground'>暂无 AI 点评内容。</p>
        )}

        {dataMd && (
          <CollapsibleSection
            summary={isSummary ? '查看估值情景表等数据' : '查看本章数据表格'}
            defaultOpen={!isSummary && DATA_OPEN_BY_DEFAULT.has(ch.key)}
          >
            <MarkdownViewer content={dataMd} />
          </CollapsibleSection>
        )}

        {warnings.length > 0 && (
          <CollapsibleSection
            muted
            summary={`部分数据源暂不可用（${warnings.length} 项），其余数据不受影响 · 点击展开技术详情`}
          >
            <ul className='space-y-1 text-xs text-muted-foreground'>
              {warnings.map((w, i) => (
                <li key={i} className='flex items-start gap-1.5'>
                  <AlertTriangle className='mt-0.5 size-3 shrink-0 text-amber-500' />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </CollapsibleSection>
        )}

        {retryable && (
          <div className='mt-3 flex justify-end'>
            <Button
              variant='outline'
              size='sm'
              disabled={!!retryingKey}
              onClick={() => onRetry?.(ch.key)}
            >
              {retryingKey === ch.key ? (
                <Loader2 className='mr-1.5 size-3.5 animate-spin' />
              ) : (
                <RotateCw className='mr-1.5 size-3.5' />
              )}
              {isSummary ? '重试综合评估' : '重试本章点评'}
            </Button>
          </div>
        )}
      </>
    )
  }

  const totalTokens = report.meta?.usage?.total_tokens ?? 0
  const durationS = report.meta?.duration_s

  return (
    <div className='space-y-4'>
      {/* 报告元信息栏 */}
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground'>
        <Badge variant='secondary'>{cacheLabel}</Badge>
        {report.meta?.generated_at && <span>生成时间：{report.meta.generated_at}</span>}
        {(report.meta?.model_name || report.meta?.model) && (
          <span>模型：{report.meta.model_name || report.meta.model}</span>
        )}
        <span>Tokens 用量：{totalTokens.toLocaleString()}</span>
        {durationS != null && durationS > 0 && <span>耗时：{durationS}s</span>}
        {actions && <div className='ms-auto flex items-center gap-2'>{actions}</div>}
      </div>

      {report.chapters.length === 0 ? (
        <p className='text-sm text-muted-foreground'>该报告没有可展示的章节</p>
      ) : (
        <div className='grid grid-cols-1 items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)]'>
          <aside className='sticky top-4 hidden rounded-xl border bg-card p-3 lg:block'>
            <div className='mb-2 px-1 text-xs font-semibold text-muted-foreground'>报告目录</div>
            <nav ref={navRef} className='space-y-0.5' aria-label='报告目录'>
              {navChapters.map((ch) => {
                const active = activeKey === ch.key
                return (
                  <a
                    key={ch.key}
                    href={`#${chapterDomId(ch.key)}`}
                    onClick={(e) => {
                      e.preventDefault()
                      scrollToChapter(ch.key)
                    }}
                    className={`block rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                      active
                        ? 'bg-primary/10 font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {ch.title}
                  </a>
                )
              })}
            </nav>
          </aside>

          <div className='min-w-0 space-y-5'>
            {summaryChapter && (
              <Card id={chapterDomId(summaryChapter.key)} className='scroll-mt-4 border-primary/20'>
                <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2 pb-3'>
                  <CardTitle className='flex flex-wrap items-center gap-2 text-base'>
                    <span>{summaryChapter.title}</span>
                    <Badge variant='outline' className='font-normal'>综合结论</Badge>
                    {summaryChapter.state !== 'ok' && (
                      <Badge variant='secondary'>{chapterStateLabel(summaryChapter.state)}</Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className='pt-0'>
                  {renderChapterBody(summaryChapter, true)}
                </CardContent>
              </Card>
            )}

            {regularChapters.map((ch) => (
              <Card key={ch.key} id={chapterDomId(ch.key)} className='scroll-mt-4'>
                <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2 pb-3'>
                  <CardTitle className='flex flex-wrap items-center gap-2 text-base'>
                    <span>{ch.title}</span>
                    {ch.state !== 'ok' && (
                      <Badge variant={canRetryChapter(ch) ? 'destructive' : 'secondary'}>
                        {chapterStateLabel(ch.state)}
                      </Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className='pt-0'>{renderChapterBody(ch, false)}</CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
