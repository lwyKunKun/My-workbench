import { useEffect, useRef, useState } from 'react'
import type { KbCitation } from '@/admin/pw-api/types'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'
import {
  citationModeLabel,
  formatRrfScore,
  getCitationMode,
} from '../lib/citation'

interface CitationBadgeProps {
  index: number
  citation?: KbCitation
}

/**
 * 正文 [n] 角标:Hover / Focus 时通过 Popover 门户展示切片预览,
 * 避免被消息滚动容器裁剪。
 */
export function CitationBadge({ index, citation }: CitationBadgeProps) {
  const [open, setOpen] = useState(false)
  const timerRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }
  const show = () => {
    clearTimer()
    setOpen(true)
  }
  const hideSoon = () => {
    clearTimer()
    timerRef.current = window.setTimeout(() => setOpen(false), 120)
  }

  useEffect(() => () => clearTimer(), [])

  if (!citation) {
    return (
      <span className='mx-0.5 inline-flex h-5 min-w-5 -translate-y-0.5 items-center justify-center rounded border border-border bg-muted px-1 align-middle text-[10px] font-semibold text-muted-foreground'>
        {index}
      </span>
    )
  }

  const mode = getCitationMode(citation)
  const score = formatRrfScore(citation.score)
  const meta = [
    citation.sectionPath,
    citation.chunkNo !== undefined && citation.chunkNo !== ''
      ? `切片 #${citation.chunkNo}`
      : null,
    mode ? citationModeLabel[mode] : null,
    score,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type='button'
          aria-label={`查看引用 ${index}:${citation.documentTitle || '未命名文档'}`}
          onMouseEnter={show}
          onMouseLeave={hideSoon}
          onFocus={show}
          onBlur={hideSoon}
          className='mx-0.5 inline-flex h-5 min-w-5 -translate-y-0.5 items-center justify-center rounded border border-border bg-muted px-1 align-middle text-[10px] font-semibold text-foreground transition-colors hover:bg-[#18181B] hover:text-white focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none dark:hover:bg-[#F4F4F5] dark:hover:text-[#09090B]'
        >
          {index}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side='top'
        align='start'
        sideOffset={6}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className='w-80 border-border bg-popover p-3 text-xs shadow-md dark:shadow-none'
      >
        <div className='flex items-start gap-2'>
          <span className='inline-flex size-5 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-semibold text-foreground'>
            {index}
          </span>
          <div className='min-w-0'>
            <p className='truncate font-medium text-foreground'>
              {citation.documentTitle || '未命名文档'}
            </p>
            {meta && (
              <p className='mt-0.5 font-mono text-[11px] text-muted-foreground'>
                {meta}
              </p>
            )}
          </div>
        </div>
        <p className='mt-2 max-h-40 overflow-y-auto border-t border-border pt-2 leading-5 whitespace-pre-wrap text-muted-foreground'>
          {citation.content || '暂无切片内容'}
        </p>
      </PopoverContent>
    </Popover>
  )
}
