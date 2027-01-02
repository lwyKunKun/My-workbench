import { useEffect, useRef, useState } from 'react'
import {
  NotebookPen,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { parseFlashLinkPreviews } from '@/admin/pw-api/flash'
import type { FlashNote } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/admin/components/ui/tooltip'
import { NoteMarkdown } from '@/admin/components/note-markdown'
import {
  CARD_COLLAPSE_HEIGHT,
  CARD_NOTE_PREVIEW_HEIGHT,
  formatFlashTime,
  isFlashType,
  ragStatusMeta,
  splitTags,
} from '../lib'

interface FlashCardProps {
  note: FlashNote
  selectionMode: boolean
  selected: boolean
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

/** 瀑布流单卡片:等宽时间戳 / 折叠正文 / 类型徽章 + 标签胶囊 + RAG 状态点 */
export function FlashCard({
  note,
  selectionMode,
  selected,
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
}: FlashCardProps) {
  const [overflowing, setOverflowing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const flash = isFlashType(note)
  const pinned = note.pinned === '1'
  const tags = splitTags(note.tags)
  const linkPreviews = parseFlashLinkPreviews(note.linkPreviews)

  // 内容高度测量(图片加载后高度会变,监听容器 resize);
  // 闪念按 320px 折叠,笔记按 260px 固定预览
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const limit = flash ? CARD_COLLAPSE_HEIGHT : CARD_NOTE_PREVIEW_HEIGHT
    const measure = () => setOverflowing(el.scrollHeight > limit + 8)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [note.content, expanded, flash])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(note.content)
      toast.success('已复制 Markdown')
    } catch {
      toast.error('复制失败,请手动选择文本')
    }
  }

  return (
    <article
      className={cn(
        'group relative mb-4 break-inside-avoid rounded-xl border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300 dark:shadow-none dark:hover:border-[#3A3A42]',
        selected
          ? 'border-zinc-500 dark:border-[#4A4A55]'
          : pinned
            ? 'border-zinc-300 dark:border-[#3A3A42]'
            : 'border-border'
      )}
    >
      {/* 顶部元数据栏 */}
      <div className='flex items-center justify-between gap-2 px-4 pt-3'>
        <div className='flex min-w-0 items-center gap-1.5'>
          <time className='font-mono text-xs text-zinc-400'>
            {formatFlashTime(note.createTime)}
          </time>
          {pinned && (
            <Pin className='size-3 shrink-0 text-zinc-400' strokeWidth={1.75} />
          )}
          {note.source === 'chat' && (
            <span className='truncate rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground'>
              来自对话
            </span>
          )}
        </div>

        {selectionMode ? (
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggleSelect(note)}
            aria-label='选择该记录'
            className='size-4'
          />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                aria-label='更多操作'
                className='size-7 rounded-md text-muted-foreground opacity-0 shadow-none transition-opacity hover:bg-accent focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100'
              >
                <MoreHorizontal className='size-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              <DropdownMenuItem onClick={() => onPin(note)}>
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? '取消置顶' : '置顶'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onEdit(note)}>
                <Pencil />
                编辑
              </DropdownMenuItem>
              {!flash && (
                <DropdownMenuItem onClick={() => onOrganize(note)}>
                  <Sparkles />
                  AI 整理
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onPromoteWiki(note)}>
                <NotebookPen />
                提升到 Wiki
              </DropdownMenuItem>
              {note.noteType !== 'NOTE' && (
                <DropdownMenuItem onClick={() => onConvert(note)}>
                  <FileText />
                  转为笔记
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => void handleCopy()}>
                <Copy />
                复制 Markdown
              </DropdownMenuItem>
              {note.ragSync === '1' && (
                <DropdownMenuItem onClick={() => onResync(note)}>
                  <RefreshCw />
                  重新同步入库
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className='text-destructive focus:text-destructive'
                onClick={() => onDelete(note)}
              >
                <Trash2 />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* 正文:闪念原位展开;笔记固定 260px 预览,点击正文/查看全文打开宽幅弹窗 */}
      <div className='px-4 pt-2'>
        {flash ? (
          <>
            <div
              ref={bodyRef}
              className={cn(
                'relative text-sm leading-6',
                overflowing && !expanded && 'max-h-[320px] overflow-hidden'
              )}
            >
              <NoteMarkdown
                content={note.content}
                linkPreviews={linkPreviews}
              />
              {overflowing && !expanded && (
                <div className='absolute inset-x-0 bottom-0 flex h-16 items-end justify-center bg-gradient-to-t from-card via-card/80 to-transparent'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    onClick={() => setExpanded(true)}
                    className='mb-1 h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
                  >
                    展开全文
                    <ChevronDown className='size-3.5' />
                  </Button>
                </div>
              )}
            </div>
            {overflowing && expanded && (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={() => setExpanded(false)}
                className='mt-1 h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
              >
                收起
                <ChevronUp className='size-3.5' />
              </Button>
            )}
          </>
        ) : (
          <div
            ref={bodyRef}
            role={selectionMode ? undefined : 'button'}
            tabIndex={selectionMode ? undefined : 0}
            aria-label={selectionMode ? undefined : '查看笔记全文'}
            onClick={(event) => {
              if (selectionMode) return
              const target = event.target as HTMLElement
              if (target.closest('a,button')) return
              onOpenNote(note)
            }}
            onKeyDown={(event) => {
              if (selectionMode || event.target !== event.currentTarget) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onOpenNote(note)
              }
            }}
            style={
              overflowing ? { maxHeight: CARD_NOTE_PREVIEW_HEIGHT } : undefined
            }
            className={cn(
              'relative rounded-md text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
              !selectionMode && 'cursor-pointer',
              overflowing && 'overflow-hidden'
            )}
          >
            <NoteMarkdown
              content={note.content}
              linkPreviews={linkPreviews}
            />
            {overflowing && (
              <div className='pointer-events-none absolute inset-x-0 bottom-0 flex h-20 items-end justify-center bg-gradient-to-t from-card via-card/85 to-transparent'>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpenNote(note)
                  }}
                  className='pointer-events-auto mb-1 h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
                >
                  查看全文
                  <ChevronDown className='size-3.5' />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 底部:类型徽章 + 标签胶囊 + RAG 状态点 */}
      <div className='flex items-center justify-between gap-2 px-4 pb-3 pt-2.5'>
        <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap',
              flash
                ? 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                : 'border-border bg-muted/60 text-muted-foreground'
            )}
          >
            {flash ? '⚡ 闪念' : '📄 笔记'}
          </span>
          {tags.map((tag) => (
            <button
              key={tag}
              type='button'
              onClick={() => onTagClick(tag)}
              className='rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-zinc-400 hover:text-foreground dark:hover:border-[#4A4A55]'
            >
              #{tag}
            </button>
          ))}
        </div>
        <RagStatusDot note={note} />
      </div>
    </article>
  )
}

/** RAG 索引状态点:emerald 已入库可检索 / amber 同步中 / rose 失败 / 空心未入库 */
function RagStatusDot({ note }: { note: FlashNote }) {
  const { dotClassName, label } = ragStatusMeta(note)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-block size-2 shrink-0 rounded-full',
            dotClassName
          )}
        />
      </TooltipTrigger>
      <TooltipContent side='left' className='max-w-64 break-words'>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
