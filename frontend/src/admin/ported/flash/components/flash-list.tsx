import { Zap } from 'lucide-react'
import type { FlashNote } from '@/admin/pw-api/types'
import { FlashCard } from './flash-card'

interface FlashListProps {
  items: FlashNote[]
  loading?: boolean
  selectionMode: boolean
  selectedIds: number[]
  onToggleSelect: (note: FlashNote) => void
  onTagClick: (tag: string) => void
  onEdit: (note: FlashNote) => void
  onPin: (note: FlashNote) => void
  onConvert: (note: FlashNote) => void
  onDelete: (note: FlashNote) => void
  onResync: (note: FlashNote) => void
  onOpenNote: (note: FlashNote) => void
  onOrganize: (note: FlashNote) => void
  onPromoteWiki: (note: FlashNote) => void
}

/** 双栏瀑布流(columns-1 md:columns-2,卡片内部 break-inside-avoid) */
export function FlashList({
  items,
  loading,
  selectionMode,
  selectedIds,
  onToggleSelect,
  onTagClick,
  onEdit,
  onPin,
  onConvert,
  onDelete,
  onResync,
  onOpenNote,
  onOrganize,
  onPromoteWiki,
}: FlashListProps) {
  if (loading) {
    return (
      <div className='flex justify-center py-16 text-sm text-muted-foreground'>
        加载中…
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className='flex flex-col items-center gap-3 py-20 text-center'>
        <span className='flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
          <Zap className='size-4.5' strokeWidth={1.75} />
        </span>
        <div>
          <p className='text-sm font-medium text-foreground'>还没有记录</p>
          <p className='mt-1 text-xs text-muted-foreground'>
            在上方输入框记录第一条闪念,支持 Markdown 与 #标签
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className='columns-1 gap-4 md:columns-2'>
      {items.map((note) => (
        <FlashCard
          key={note.id}
          note={note}
          selectionMode={selectionMode}
          selected={selectedIds.includes(note.id ?? -1)}
          onToggleSelect={onToggleSelect}
          onTagClick={onTagClick}
          onEdit={onEdit}
          onPin={onPin}
          onConvert={onConvert}
          onDelete={onDelete}
          onResync={onResync}
          onOpenNote={onOpenNote}
          onOrganize={onOrganize}
              onPromoteWiki={onPromoteWiki}
        />
      ))}
    </div>
  )
}
