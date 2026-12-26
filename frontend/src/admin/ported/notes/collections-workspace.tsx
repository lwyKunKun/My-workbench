import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteNoteCollection,
  getNoteCollection,
  listNoteCollections,
  removeNoteCollectionItem,
  reorderNoteCollectionItems,
  updateNoteCollectionItem,
} from '@/admin/pw-api/note-collection'
import type {
  NoteCollectionChapter,
  NoteCollectionDetail,
  NoteCollectionSummary,
} from '@/admin/pw-api/types'
import { formatFlashTime } from '@/admin/ported/flash/lib'
import { cn } from '@/admin/pw-lib/utils'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { CollectionAddNotesDialog } from './collection-add-notes-dialog'
import { CollectionDialog } from './collection-dialog'
import { getCollectionCover } from './cover-colors'

interface CollectionsWorkspaceProps {
  /** 当前选中的专栏 id(来自 URL;为空时默认展示第一个) */
  collectionId?: number
  onSelectCollection: (id: number | undefined) => void
  onOpenNote: (noteId: number, collectionId: number) => void
}

function chapterTitle(chapter: NoteCollectionChapter): string {
  return (
    chapter.chapterTitle?.trim() ||
    chapter.noteTitle?.trim() ||
    '未命名笔记'
  )
}

/**
 * 专栏合集工作区:左侧专栏列表 + 右侧章节目录。
 * 支持新建/编辑/删除专栏、批量添加笔记、章节别名、原生拖拽排序与从章节进入阅读。
 */
export function CollectionsWorkspace({
  collectionId,
  onSelectCollection,
  onOpenNote,
}: CollectionsWorkspaceProps) {
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; collection: NoteCollectionDetail } | null
  >(null)
  const [deleteTarget, setDeleteTarget] = useState<
    NoteCollectionSummary | NoteCollectionDetail | null
  >(null)
  const [addOpen, setAddOpen] = useState(false)
  const [editingChapter, setEditingChapter] =
    useState<NoteCollectionChapter | null>(null)
  const [dragItemId, setDragItemId] = useState<number | null>(null)
  const [dragOverId, setDragOverId] = useState<number | null>(null)

  const collectionsQuery = useQuery({
    queryKey: ['noteCollections'],
    queryFn: listNoteCollections,
  })
  const collections = useMemo(
    () => collectionsQuery.data ?? [],
    [collectionsQuery.data]
  )
  const selectedId = collectionId ?? collections[0]?.id ?? null

  const detailQuery = useQuery({
    queryKey: ['noteCollection', selectedId],
    queryFn: () => getNoteCollection(selectedId as number),
    enabled: selectedId != null,
  })
  const detail = detailQuery.data ?? null

  const invalidateLists = () => {
    void queryClient.invalidateQueries({ queryKey: ['noteCollections'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteNoteCollection(id),
    onSuccess: (_data, id) => {
      toast.success('专栏已删除')
      setDeleteTarget(null)
      queryClient.setQueryData<NoteCollectionSummary[]>(
        ['noteCollections'],
        (prev) => prev?.filter((item) => item.id !== id)
      )
      queryClient.removeQueries({ queryKey: ['noteCollection', id] })
      if (selectedId === id) onSelectCollection(undefined)
      invalidateLists()
    },
  })

  const removeItemMutation = useMutation({
    mutationFn: (vars: { collectionId: number; itemId: number }) =>
      removeNoteCollectionItem(vars.collectionId, vars.itemId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['noteCollection', updated.id], updated)
      invalidateLists()
      toast.success('已移出专栏')
    },
  })

  const reorderMutation = useMutation({
    mutationFn: (vars: { collectionId: number; itemIds: number[] }) =>
      reorderNoteCollectionItems(vars.collectionId, vars.itemIds),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({
        queryKey: ['noteCollection', vars.collectionId],
      })
      const previous = queryClient.getQueryData<NoteCollectionDetail>([
        'noteCollection',
        vars.collectionId,
      ])
      if (previous) {
        const byId = new Map(previous.chapters.map((item) => [item.itemId, item]))
        const chapters = vars.itemIds
          .map((itemId, index) => {
            const chapter = byId.get(itemId)
            return chapter ? { ...chapter, sortOrder: index } : null
          })
          .filter((chapter): chapter is NoteCollectionChapter => chapter !== null)
        queryClient.setQueryData(['noteCollection', vars.collectionId], {
          ...previous,
          chapters,
        })
      }
      return { previous, collectionId: vars.collectionId }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          ['noteCollection', context.collectionId],
          context.previous
        )
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['noteCollection', updated.id], updated)
    },
  })

  const moveChapter = (itemId: number, direction: -1 | 1) => {
    if (!detail) return
    const ids = detail.chapters.map((chapter) => chapter.itemId)
    const index = ids.indexOf(itemId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= ids.length) return
    const next = [...ids]
    ;[next[index], next[target]] = [next[target], next[index]]
    reorderMutation.mutate({ collectionId: detail.id, itemIds: next })
  }

  const handleDrop = (targetItemId: number) => {
    if (!detail || dragItemId == null) return
    const ids = detail.chapters.map((chapter) => chapter.itemId)
    const from = ids.indexOf(dragItemId)
    const to = ids.indexOf(targetItemId)
    setDragItemId(null)
    setDragOverId(null)
    if (from < 0 || to < 0 || from === to) return
    const next = [...ids]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    reorderMutation.mutate({ collectionId: detail.id, itemIds: next })
  }

  const selectCollection = (id: number) => {
    setAddOpen(false)
    setEditingChapter(null)
    onSelectCollection(id)
  }

  const cover = detail
    ? getCollectionCover(detail.coverColor)
    : getCollectionCover(undefined)

  return (
    <>
      <div className='mt-2 grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]'>
        {/* 左侧:专栏列表 */}
        <aside className='min-w-0 space-y-3'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-xs text-muted-foreground'>
              {collections.length > 0
                ? `共 ${collections.length} 个专栏`
                : '体系化整理笔记'}
            </span>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='h-8 gap-1 rounded-lg px-2.5 text-xs'
              onClick={() => setDialog({ mode: 'create' })}
            >
              <Plus className='size-3.5' />
              新建专栏
            </Button>
          </div>

          {collectionsQuery.isPending ? (
            <div className='flex items-center justify-center py-10'>
              <Loader2 className='size-4 animate-spin text-muted-foreground' />
            </div>
          ) : collections.length === 0 ? (
            <div className='rounded-xl border border-dashed border-border px-4 py-8 text-center'>
              <BookOpen className='mx-auto size-5 text-muted-foreground' />
              <p className='mt-2 text-sm font-medium text-foreground'>
                还没有专栏
              </p>
              <p className='mt-1 text-xs leading-5 text-muted-foreground'>
                新建一个专栏，把相关笔记按章节组织起来。
              </p>
            </div>
          ) : (
            <div className='space-y-1'>
              {collections.map((collection) => {
                const active = collection.id === selectedId
                const token = getCollectionCover(collection.coverColor)
                return (
                  <button
                    key={collection.id}
                    type='button'
                    onClick={() => selectCollection(collection.id)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      active
                        ? 'border-zinc-300 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-[#3A3A42]'
                        : 'border-transparent hover:border-border hover:bg-muted/30'
                    )}
                  >
                    <span
                      className='mt-0.5 h-8 w-1.5 shrink-0 rounded-full'
                      style={{ backgroundColor: token.swatch }}
                      aria-hidden='true'
                    />
                    <span className='min-w-0 flex-1'>
                      <span className='flex items-center gap-2'>
                        <span className='min-w-0 flex-1 truncate text-sm font-medium text-foreground'>
                          {collection.title}
                        </span>
                        <span className='shrink-0 font-mono text-[10px] text-muted-foreground'>
                          {collection.chapterCount} 篇
                        </span>
                      </span>
                      {collection.description && (
                        <span className='mt-0.5 line-clamp-2 block text-[11px] leading-4 text-muted-foreground'>
                          {collection.description}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </aside>

        {/* 右侧:专栏详情与章节目录 */}
        {selectedId == null ? (
          <section className='flex min-h-[280px] min-w-0 items-center justify-center rounded-xl border border-dashed border-border px-6 text-center'>
            <div>
              <BookOpen className='mx-auto size-5 text-muted-foreground' />
              <p className='mt-2 text-sm text-muted-foreground'>
                新建或选择一个专栏查看章节目录
              </p>
            </div>
          </section>
        ) : detailQuery.isPending ? (
          <div className='flex min-h-[280px] items-center justify-center'>
            <Loader2 className='size-4 animate-spin text-muted-foreground' />
          </div>
        ) : detailQuery.isError || !detail ? (
          <section className='flex min-h-[280px] min-w-0 items-center justify-center rounded-xl border border-dashed border-border px-6 text-center'>
            <p className='text-sm text-muted-foreground'>
              专栏不存在或已被删除
            </p>
          </section>
        ) : (
          <section className='min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5'>
            <header className='flex flex-wrap items-start justify-between gap-3'>
              <div className='flex min-w-0 items-start gap-3'>
                <span
                  className='mt-1 h-9 w-1.5 shrink-0 rounded-full'
                  style={{ backgroundColor: cover.swatch }}
                  aria-hidden='true'
                />
                <div className='min-w-0'>
                  <h2 className='truncate text-base leading-6 font-semibold tracking-tight'>
                    {detail.title}
                  </h2>
                  {detail.description && (
                    <p className='mt-1 text-xs leading-5 text-muted-foreground'>
                      {detail.description}
                    </p>
                  )}
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-1'>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none'
                  onClick={() =>
                    setDialog({ mode: 'edit', collection: detail })
                  }
                >
                  <Pencil className='size-3.5' />
                  编辑
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none hover:text-destructive'
                  onClick={() => setDeleteTarget(detail)}
                >
                  <Trash2 className='size-3.5' />
                  删除
                </Button>
              </div>
            </header>

            <div className='mt-4 flex items-center justify-between gap-3 border-t border-border pt-4'>
              <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                <span>章节目录</span>
                <span className='rounded-full border border-border px-1.5 py-0 text-[10px] tabular-nums'>
                  {detail.chapters.length}
                </span>
              </div>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='h-8 gap-1.5 rounded-lg text-xs'
                onClick={() => setAddOpen(true)}
              >
                <Plus className='size-3.5' />
                添加笔记
              </Button>
            </div>

            {detail.chapters.length === 0 ? (
              <div className='mt-4 rounded-lg border border-dashed border-border px-4 py-9 text-center'>
                <p className='text-sm text-muted-foreground'>
                  还没有章节，从笔记库添加笔记开始组织专栏。
                </p>
                <Button
                  type='button'
                  size='sm'
                  className='mt-3 h-8 gap-1.5 rounded-lg text-xs'
                  onClick={() => setAddOpen(true)}
                >
                  <Plus className='size-3.5' />
                  添加笔记
                </Button>
              </div>
            ) : (
              <ol className='mt-3 space-y-0.5'>
                {detail.chapters.map((chapter, index) => {
                  const alias = chapter.chapterTitle?.trim()
                  const showOriginal =
                    alias && chapter.noteTitle && alias !== chapter.noteTitle.trim()
                  const dragging = dragItemId === chapter.itemId
                  const dragOver =
                    dragOverId === chapter.itemId &&
                    dragItemId != null &&
                    dragItemId !== chapter.itemId
                  return (
                    <li
                      key={chapter.itemId}
                      onDragOver={(event) => {
                        if (dragItemId == null) return
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'move'
                        if (dragOverId !== chapter.itemId) {
                          setDragOverId(chapter.itemId)
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverId === chapter.itemId) setDragOverId(null)
                      }}
                      onDrop={(event) => {
                        event.preventDefault()
                        handleDrop(chapter.itemId)
                      }}
                      className={cn(
                        'group flex items-center gap-1.5 rounded-lg border px-1.5 py-2 transition-colors',
                        dragOver
                          ? 'border-zinc-400 bg-accent/60 dark:border-[#4A4A55]'
                          : 'border-transparent hover:border-border hover:bg-muted/30',
                        dragging && 'opacity-50'
                      )}
                    >
                      <button
                        type='button'
                        draggable
                        aria-label='拖拽调整章节顺序'
                        title='拖拽调整顺序'
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = 'move'
                          event.dataTransfer.setData(
                            'text/plain',
                            String(chapter.itemId)
                          )
                          setDragItemId(chapter.itemId)
                        }}
                        onDragEnd={() => {
                          setDragItemId(null)
                          setDragOverId(null)
                        }}
                        className='flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing'
                      >
                        <GripVertical className='size-4' strokeWidth={1.75} />
                      </button>
                      <span className='w-5 shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums'>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <button
                        type='button'
                        onClick={() => onOpenNote(chapter.noteId, detail.id)}
                        className='min-w-0 flex-1 rounded-md px-1 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
                      >
                        <span className='block truncate text-sm font-medium text-foreground'>
                          {chapterTitle(chapter)}
                        </span>
                        {showOriginal && (
                          <span className='block truncate text-[11px] text-muted-foreground'>
                            原标题：{chapter.noteTitle}
                          </span>
                        )}
                      </button>
                      <span className='hidden shrink-0 font-mono text-[11px] text-muted-foreground sm:inline'>
                        {formatFlashTime(chapter.noteUpdateTime)}
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            aria-label='章节操作'
                            className='size-7 shrink-0 rounded-md text-muted-foreground opacity-0 shadow-none transition-opacity hover:bg-accent focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100'
                          >
                            <MoreHorizontal className='size-4' />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align='end' className='w-40'>
                          <DropdownMenuItem
                            onClick={() => onOpenNote(chapter.noteId, detail.id)}
                          >
                            <BookOpen />
                            阅读
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setEditingChapter(chapter)}
                          >
                            <Pencil />
                            编辑章节名
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={index === 0}
                            onClick={() => moveChapter(chapter.itemId, -1)}
                          >
                            <ChevronUp />
                            上移
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={index === detail.chapters.length - 1}
                            onClick={() => moveChapter(chapter.itemId, 1)}
                          >
                            <ChevronDown />
                            下移
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className='text-destructive focus:text-destructive'
                            onClick={() =>
                              removeItemMutation.mutate({
                                collectionId: detail.id,
                                itemId: chapter.itemId,
                              })
                            }
                          >
                            <Trash2 />
                            移出专栏
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        )}
      </div>

      {dialog && (
        <CollectionDialog
          key={dialog.mode === 'edit' ? dialog.collection.id : 'create'}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          collection={dialog.mode === 'edit' ? dialog.collection : null}
          onSaved={(saved) => {
            setDialog(null)
            onSelectCollection(saved.id)
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !deleteMutation.isPending) setDeleteTarget(null)
          }}
          title='删除专栏'
          desc={`删除「${deleteTarget.title}」后不可恢复，专栏内的笔记本身不会被删除。`}
          confirmText='删除'
          cancelBtnText='取消'
          destructive
          isLoading={deleteMutation.isPending}
          handleConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      )}

      {addOpen && detail && (
        <CollectionAddNotesDialog
          key={`${detail.id}-add`}
          open
          onOpenChange={setAddOpen}
          collectionId={detail.id}
          existingNoteIds={detail.chapters.map((chapter) => chapter.noteId)}
          onAdded={(updated) => {
            queryClient.setQueryData(['noteCollection', updated.id], updated)
            setAddOpen(false)
          }}
        />
      )}

      {editingChapter && detail && (
        <ChapterTitleDialog
          key={`${detail.id}-${editingChapter.itemId}`}
          collectionId={detail.id}
          chapter={editingChapter}
          onClose={() => setEditingChapter(null)}
        />
      )}
    </>
  )
}

/** 章节别名编辑弹窗(留空则回退展示笔记原标题) */
function ChapterTitleDialog({
  collectionId,
  chapter,
  onClose,
}: {
  collectionId: number
  chapter: NoteCollectionChapter
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(chapter.chapterTitle ?? '')

  const mutation = useMutation({
    mutationFn: () =>
      updateNoteCollectionItem(
        collectionId,
        chapter.itemId,
        title.trim() || null
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(['noteCollection', updated.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['noteCollections'] })
      toast.success('章节标题已更新')
      onClose()
    },
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose()
      }}
    >
      <DialogContent className='sm:max-w-[440px]'>
        <DialogHeader>
          <DialogTitle>编辑章节名</DialogTitle>
          <DialogDescription>
            留空则展示笔记最新标题「{chapter.noteTitle || '未命名笔记'}」。
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-1.5'>
          <Label htmlFor='chapter-title'>章节别名</Label>
          <Input
            id='chapter-title'
            value={title}
            maxLength={200}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
            placeholder={chapter.noteTitle || '未命名笔记'}
          />
        </div>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            disabled={mutation.isPending}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && <Loader2 className='size-4 animate-spin' />}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
