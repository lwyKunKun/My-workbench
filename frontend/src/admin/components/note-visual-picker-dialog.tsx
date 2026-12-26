import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Loader2, Search, Unlink, X } from 'lucide-react'
import { getFlashNote, listFlashNoteOptions, parseFlashLinkPreviews } from '@/admin/pw-api/flash'
import type { NoteOption } from '@/admin/pw-api/types'
import { formatFlashTime } from '@/admin/ported/flash/lib'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import { NoteMarkdown } from '@/admin/components/note-markdown'

interface NoteVisualPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 当前已关联的笔记 id,重新打开时默认选中 */
  value?: number | null
  onSelect: (note: NoteOption) => void
}

/**
 * 图谱节点关联笔记的双栏可视化选择器:
 * 左侧为带摘要/标签/更新时间的笔记卡片列表,右侧实时预览选中笔记全文。
 * 单击卡片切换预览,双击卡片或底部按钮确认关联。
 */
export function NoteVisualPickerDialog({
  open,
  onOpenChange,
  value,
  onSelect,
}: NoteVisualPickerDialogProps) {
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(value ?? null)

  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(search.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [search])

  const optionsQuery = useQuery({
    queryKey: ['flashNoteOptions', 'visual', 40, keyword],
    queryFn: () =>
      listFlashNoteOptions({
        keyword: keyword || undefined,
        limit: 40,
      }),
    enabled: open,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  })
  const items = useMemo(
    () => optionsQuery.data ?? [],
    [optionsQuery.data]
  )

  const selectedItem = useMemo(
    () => items.find((note) => note.id === selectedId) ?? null,
    [items, selectedId]
  )

  const detailQuery = useQuery({
    queryKey: ['flashNote', selectedId],
    queryFn: () => getFlashNote(selectedId as number),
    enabled: open && selectedId != null,
    staleTime: 30_000,
  })
  const detail = detailQuery.data ?? null
  const detailLoading = selectedId != null && detailQuery.isPending
  const detailMissing =
    selectedId != null &&
    !detailLoading &&
    (detailQuery.isError || detailQuery.data === null)

  const selectedNote: NoteOption | null = useMemo(() => {
    if (selectedItem) return selectedItem
    if (detail?.id != null) {
      return {
        id: detail.id,
        title: detail.title,
        updateTime: detail.updateTime,
      }
    }
    return null
  }, [selectedItem, detail])

  const canConfirm =
    selectedNote !== null && !detailLoading && !detailMissing

  const confirmSelection = (note: NoteOption) => {
    onSelect(note)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className='flex h-[82vh] max-h-[760px] w-[94vw] max-w-[960px] flex-col gap-0 overflow-hidden rounded-xl border-border bg-white p-0 shadow-xl sm:max-w-[960px] dark:bg-[#16161A]'
      >
        <DialogTitle className='sr-only'>选择要关联的笔记</DialogTitle>
        <DialogDescription className='sr-only'>
          搜索并预览笔记,选择要关联到当前节点的笔记
        </DialogDescription>

        <header className='shrink-0 border-b border-border px-5 py-4'>
          <div className='flex items-start justify-between gap-4'>
            <div>
              <h2 className='text-sm font-medium text-foreground'>
                选择要关联的笔记
              </h2>
              <p className='mt-1 text-xs text-muted-foreground'>
                点击左侧笔记查看右侧全文预览，确认后关联到当前节点。
              </p>
            </div>
            <Button
              type='button'
              variant='ghost'
              size='icon'
              aria-label='关闭'
              onClick={() => onOpenChange(false)}
              className='size-8 shrink-0 rounded-lg text-muted-foreground shadow-none'
            >
              <X className='size-4' />
            </Button>
          </div>
          <div className='relative mt-3'>
            <Search className='pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder='搜索笔记标题或正文…'
              autoFocus
              className='h-9 rounded-lg pl-8 text-sm'
            />
            {optionsQuery.isFetching && (
              <Loader2 className='absolute top-1/2 right-3 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground' />
            )}
          </div>
        </header>

        <div className='grid min-h-0 flex-1 grid-cols-[minmax(0,360px)_minmax(0,1fr)]'>
          {/* 左侧:笔记卡片列表 */}
          <div className='min-h-0 overflow-y-auto border-r border-border p-2.5'>
            {optionsQuery.isPending ? (
              <div className='space-y-2'>
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className='h-24 animate-pulse rounded-xl bg-muted/60'
                  />
                ))}
              </div>
            ) : optionsQuery.isError ? (
              <div className='flex h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center'>
                <p className='text-sm text-muted-foreground'>
                  笔记加载失败，请稍后重试
                </p>
              </div>
            ) : items.length === 0 ? (
              <div className='flex h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center'>
                <span className='flex size-9 items-center justify-center rounded-xl border border-border bg-muted/30 text-muted-foreground'>
                  <FileText className='size-4' strokeWidth={1.75} />
                </span>
                <p className='text-sm text-muted-foreground'>
                  {keyword ? '没有匹配的笔记' : '还没有可关联的笔记'}
                </p>
              </div>
            ) : (
              <div className='space-y-1'>
                {items.map((note) => {
                  const selected = note.id === selectedId
                  const tags = splitTags(note.tags)
                  return (
                    <button
                      key={note.id}
                      type='button'
                      onClick={() => setSelectedId(note.id)}
                      onDoubleClick={() => confirmSelection(note)}
                      className={cn(
                        'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
                        selected
                          ? 'border-zinc-400 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-[#4A4A55]'
                          : 'border-transparent hover:border-border hover:bg-card/70'
                      )}
                    >
                      <div className='flex items-start justify-between gap-2'>
                        <span className='min-w-0 flex-1 truncate text-sm font-medium text-foreground'>
                          {note.title?.trim() || '未命名笔记'}
                        </span>
                        {value === note.id && (
                          <span className='shrink-0 rounded-full border border-border px-1.5 py-0 text-[10px] leading-4 text-muted-foreground'>
                            已关联
                          </span>
                        )}
                      </div>
                      <p className='mt-1 line-clamp-2 min-h-9 text-xs leading-[18px] text-muted-foreground'>
                        {note.excerpt?.trim() || '暂无正文摘要'}
                      </p>
                      {tags.length > 0 && (
                        <div className='mt-1.5 flex flex-wrap items-center gap-1'>
                          {tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className='rounded-full border border-border px-1.5 py-0 text-[10px] leading-4 text-muted-foreground'
                            >
                              #{tag}
                            </span>
                          ))}
                          {tags.length > 3 && (
                            <span className='text-[10px] text-muted-foreground'>
                              +{tags.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                      <div className='mt-1.5 font-mono text-[10px] text-muted-foreground/80'>
                        {formatFlashTime(note.updateTime)} 更新
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* 右侧:选中笔记全文预览 */}
          <div className='min-h-0 overflow-y-auto bg-muted/15'>
            {selectedId == null ? (
              <div className='flex h-full flex-col items-center justify-center gap-2.5 px-6 text-center'>
                <span className='flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
                  <FileText className='size-4.5' strokeWidth={1.75} />
                </span>
                <div>
                  <p className='text-sm text-muted-foreground'>
                    选择左侧笔记查看预览
                  </p>
                  <p className='mt-1 text-xs text-muted-foreground/80'>
                    双击卡片可直接确认关联
                  </p>
                </div>
              </div>
            ) : detailLoading ? (
              <div className='flex h-full items-center justify-center gap-2 text-sm text-muted-foreground'>
                <Loader2 className='size-4 animate-spin' />
                正在加载笔记…
              </div>
            ) : detailMissing || !detail ? (
              <div className='flex h-full flex-col items-center justify-center gap-2.5 px-6 text-center'>
                <Unlink className='size-5 text-muted-foreground' />
                <p className='text-sm text-muted-foreground'>
                  笔记不存在或已被删除
                </p>
              </div>
            ) : (
              <div className='p-5'>
                <div className='border-b border-border pb-4'>
                  <h3 className='text-lg leading-7 font-semibold tracking-tight text-foreground'>
                    {detail.title?.trim() || '未命名笔记'}
                  </h3>
                  <div className='mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground'>
                    <span className='font-mono'>
                      {formatFlashTime(detail.updateTime ?? detail.createTime)}{' '}
                      更新
                    </span>
                    {splitTags(detail.tags).map((tag) => (
                      <span
                        key={tag}
                        className='rounded-full border border-border px-1.5 py-0 text-[10px] leading-4'
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                {detail.content ? (
                  <NoteMarkdown
                    content={detail.content}
                    linkPreviews={parseFlashLinkPreviews(detail.linkPreviews)}
                    onOpenNote={(noteId) =>
                      window.open(
                        `/notes?note=${noteId}`,
                        '_blank',
                        'noopener,noreferrer'
                      )
                    }
                    className='mt-4 text-sm'
                  />
                ) : (
                  <p className='mt-4 text-sm text-muted-foreground'>
                    该笔记暂无正文内容。
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <footer className='flex shrink-0 items-center justify-between gap-3 border-t border-border px-5 py-3'>
          <div className='min-w-0 truncate text-xs text-muted-foreground'>
            {selectedNote ? (
              <>
                已选：
                <span className='text-foreground'>
                  {selectedNote.title?.trim() || '未命名笔记'}
                </span>
              </>
            ) : (
              '请选择一篇笔记'
            )}
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => onOpenChange(false)}
              className='h-8 rounded-lg text-xs'
            >
              取消
            </Button>
            <Button
              type='button'
              size='sm'
              disabled={!canConfirm}
              onClick={() => {
                if (selectedNote) confirmSelection(selectedNote)
              }}
              className='h-8 gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
            >
              {detailLoading && <Loader2 className='size-3.5 animate-spin' />}
              关联这篇笔记
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
