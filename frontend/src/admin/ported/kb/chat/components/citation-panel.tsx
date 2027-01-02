import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ExternalLink, FileText } from 'lucide-react'
import type { KbCitation } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/admin/components/ui/collapsible'
import {
  citationModeLabel,
  formatCitationSummary,
  formatRrfScore,
  getCitationMode,
} from '../lib/citation'

/** Wiki 同步引用：后端下发 wikiPath 标记（来自「个人 Wiki」空间），可跳转 Wiki 浏览 */
function isWikiSynced(citation: KbCitation): boolean {
  return !!citation.wikiPath
}

function wikiBaseName(citation: KbCitation): string {
  const path = citation.fileName ?? ''
  const base = path.split('/').pop() || path
  return citation.documentTitle === path ? base : citation.documentTitle || base
}

function wikiLinkTarget(citation: KbCitation): string {
  const path = citation.wikiPath || citation.fileName || ''
  const segments = path.split('/')
  const name = segments.pop() ?? ''
  const dir = segments.join('/')
  const root = citation.wikiRootCode
    ? `&root=${encodeURIComponent(citation.wikiRootCode)}`
    : ''
  return `/knowledge/wiki?path=${encodeURIComponent(dir)}&file=${encodeURIComponent(name)}${root}`
}

function openInWiki(citation: KbCitation) {
  const target = wikiLinkTarget(citation)
  window.open(target, '_blank')
}

function CitationCard({
  citation,
  index,
}: {
  citation: KbCitation
  index: number
}) {
  const mode = getCitationMode(citation)
  const score = formatRrfScore(citation.score)
  return (
    <div className='rounded-xl border border-border bg-card p-3 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <span className='inline-flex size-5 items-center justify-center rounded bg-muted font-semibold text-foreground'>
          {index + 1}
        </span>
        {isWikiSynced(citation) ? (
          <button
            type='button'
            className='font-medium text-foreground hover:text-primary hover:underline'
            title='在个人 Wiki（编译库）中查看'
            onClick={() => openInWiki(citation)}
          >
            {wikiBaseName(citation)}
          </button>
        ) : (
          <span className='font-medium text-foreground'>
            {citation.documentTitle || '未命名文档'}
          </span>
        )}
        {isWikiSynced(citation) && (
          <Link
            to={wikiLinkTarget(citation)}
            className='inline-flex items-center gap-0.5 rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-400'
            title='跳转个人 Wiki 浏览原文'
          >
            <ExternalLink className='size-3' />
            Wiki
          </Link>
        )}
        {citation.sourceType === 'flash' && (
          <span className='rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400'>
            ⚡ 闪念
          </span>
        )}
        {citation.sourceType === 'mindmap' && (
          <span className='rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400'>
            🧠 导图
          </span>
        )}
        {citation.sourceType === 'github' && (
          <span className='rounded-full border border-slate-500/20 bg-slate-500/10 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300'>
            ▣ GitHub
          </span>
        )}
        {citation.sectionPath && (
          <span className='truncate text-muted-foreground'>
            / {citation.sectionPath}
          </span>
        )}
        {citation.chunkNo !== undefined && citation.chunkNo !== '' && (
          <span className='rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground'>
            #{citation.chunkNo}
          </span>
        )}
        <div className='ms-auto flex flex-wrap items-center gap-1'>
          {mode && (
            <span className='rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400'>
              {citationModeLabel[mode]}
            </span>
          )}
          {score && (
            <span className='rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground'>
              {score}
            </span>
          )}
        </div>
      </div>
      <p className='mt-2 leading-6 whitespace-pre-wrap text-muted-foreground'>
        {citation.content || '暂无切片内容'}
      </p>
    </div>
  )
}

/**
 * 引用来源:默认一行紧凑胶囊,点击展开完整原文切片,
 * 保留文档名、切片编号、检索分支与 RRF 融合分数。
 */
export function CitationPanel({ citations }: { citations: KbCitation[] }) {
  const [open, setOpen] = useState(false)
  if (citations.length === 0) return null
  const summary = formatCitationSummary(citations[0])

  return (
    <Collapsible open={open} onOpenChange={setOpen} className='mt-3'>
      <CollapsibleTrigger asChild>
        <button
          type='button'
          aria-expanded={open}
          className='group inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-zinc-300 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none dark:hover:border-[#3A3A42]'
        >
          <FileText className='size-3.5 shrink-0' />
          <span className='shrink-0 font-medium'>
            引用 {citations.length} 条来源
          </span>
          <span className='hidden min-w-0 truncate text-muted-foreground sm:inline'>
            · {summary}
          </span>
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 transition-transform duration-200',
              open && 'rotate-180'
            )}
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className='CollapsibleContent'>
        <div className='mt-2 grid gap-2'>
          {citations.map((citation, index) => (
            <CitationCard
              key={`${citation.documentId}-${citation.chunkNo}-${index}`}
              citation={citation}
              index={index}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
