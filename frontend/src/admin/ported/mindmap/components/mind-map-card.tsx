import { Network } from 'lucide-react'
import type { MindMap } from '@/admin/pw-api/types'
import { formatMindMapTime } from '@/admin/ported/mindmap/lib'
import { splitTags } from '@/admin/pw-lib/tags'
import { Badge } from '@/admin/components/ui/badge'

interface MindMapCardProps {
  map: MindMap
  onOpen: (map: MindMap) => void
}

/**
 * 工作台只读卡片:标题、摘要、标签、节点数与更新时间。
 */
export function MindMapCard({ map, onOpen }: MindMapCardProps) {
  const tags = splitTags(map.tags)
  return (
    <button
      type='button'
      onClick={() => onOpen(map)}
      className='group flex min-h-[150px] flex-col rounded-xl border border-border bg-card p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300 focus-visible:border-zinc-400 focus-visible:outline-none dark:shadow-none dark:hover:border-[#3A3A42]'
    >
      <div className='flex items-start justify-between gap-3'>
        <h3 className='line-clamp-1 text-sm font-medium text-foreground'>
          {map.title}
        </h3>
        <span className='shrink-0 font-mono text-[11px] text-muted-foreground'>
          {map.nodeCount ?? 0} 节点
        </span>
      </div>
      {map.summary && (
        <p className='mt-1.5 line-clamp-2 text-xs leading-5 text-muted-foreground'>
          {map.summary}
        </p>
      )}
      {tags.length > 0 && (
        <div className='mt-2.5 flex flex-wrap items-center gap-1.5'>
          {tags.slice(0, 4).map((tag) => (
            <Badge
              key={tag}
              variant='outline'
              className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
            >
              #{tag}
            </Badge>
          ))}
          {tags.length > 4 && (
            <span className='text-[10px] text-muted-foreground'>
              +{tags.length - 4}
            </span>
          )}
        </div>
      )}
      <div className='mt-auto flex items-center justify-between pt-3 text-[11px] text-muted-foreground'>
        <time className='font-mono'>{formatMindMapTime(map.updateTime)}</time>
        <span className='inline-flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100'>
          <Network className='size-3.5' strokeWidth={1.75} />
          只读查看
        </span>
      </div>
    </button>
  )
}
