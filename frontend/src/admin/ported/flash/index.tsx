import { useEffect, useMemo, useState } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { wikiPromoteFlash } from '@/admin/pw-api/life'
import {
  addFlashNote,
  convertFlashNote,
  deleteFlashNotes,
  listFlashNotes,
  listFlashTags,
  pinFlashNote,
  resyncFlashNote,
} from '@/admin/pw-api/flash'
import type { FlashNote } from '@/admin/pw-api/types'
import { getNoteCollection } from '@/admin/pw-api/note-collection'
import { CollectionsWorkspace } from '@/admin/ported/notes/collections-workspace'
import { cn } from '@/admin/pw-lib/utils'
import { ModeSwitch } from '@/admin/components/layout/mode-switch'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { WikiRootPickDialog } from '@/admin/components/wiki-root-pick-dialog'
import { Button } from '@/admin/components/ui/button'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'
import { FlashComposer } from './components/flash-editor'
import { FlashFilters, type FlashScope } from './components/flash-filters'
import { FlashList } from './components/flash-list'
import { FlashEditDialog } from './components/flash-edit-dialog'
import { FlashMergeDialog } from './components/flash-merge-dialog'
import { FlashOrganizeDialog } from './components/flash-organize-dialog'
import { FlashNoteDialog } from './components/flash-note-dialog'
import { isFlashType } from './lib'
import type {
  NoteReaderCollectionContext,
  NotesSearch,
  NotesSearchChangeOptions,
} from '@/admin/ported/notes/types'

const PAGE_SIZE = 20

export type FlashPageMode = 'flash' | 'notes'

interface FlashNotesPageProps {
  mode: FlashPageMode
  /** notes 路由注入的 URL 查询状态;提供后阅读弹窗由 URL 驱动 */
  notesSearch?: NotesSearch
  onNotesSearchChange?: (
    next: NotesSearch,
    options?: NotesSearchChangeOptions
  ) => void
}

/**
 * 闪念/笔记页(Blinko 风格):顶部速记编辑器 + 双栏瀑布流。
 * /flash 与 /notes 复用本页,仅默认类型与默认筛选不同。
 */
export function FlashNotesPage({
  mode,
  notesSearch,
  onNotesSearchChange,
}: FlashNotesPageProps) {
  const queryClient = useQueryClient()
  const [scope, setScope] = useState<FlashScope>(mode === 'notes' ? 'NOTE' : 'all')
  const [tag, setTag] = useState('')
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [editTarget, setEditTarget] = useState<FlashNote | null>(null)
  const [noteTarget, setNoteTarget] = useState<FlashNote | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FlashNote | null>(null)
  const [promoteTarget, setPromoteTarget] = useState<FlashNote | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [mergeOpen, setMergeOpen] = useState(false)
  const [organizeTarget, setOrganizeTarget] = useState<FlashNote | null>(null)

  const title = mode === 'notes' ? '笔记' : '闪念'
  const urlDriven =
    mode === 'notes' &&
    notesSearch !== undefined &&
    onNotesSearchChange !== undefined
  const activeSearch: NotesSearch = notesSearch ?? {}

  // 关键词防抖
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const notesQuery = useInfiniteQuery({
    queryKey: ['flashNotes', scope, tag, keyword],
    queryFn: ({ pageParam }) =>
      listFlashNotes({
        pageNum: pageParam,
        pageSize: PAGE_SIZE,
        noteType: scope === 'FLASH' || scope === 'NOTE' ? scope : undefined,
        pinned: scope === 'pinned' ? '1' : undefined,
        tag: tag || undefined,
        keyword: keyword || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.rows.length, 0)
      return loaded < lastPage.total ? allPages.length + 1 : undefined
    },
    placeholderData: (prev) => prev,
    // 有记录在同步中时轮询 RAG 状态点
    refetchInterval: (query) => {
      const pages = query.state.data?.pages ?? []
      const syncing = pages.some((page) =>
        page.rows.some(
          (row) =>
            row.ragSync === '1' &&
            (row.ragStatus === 'pending' || row.ragStatus === 'processing')
        )
      )
      return syncing ? 3000 : false
    },
  })

  const items = useMemo(
    () => notesQuery.data?.pages.flatMap((page) => page.rows) ?? [],
    [notesQuery.data]
  )

  const tagsQuery = useQuery({
    queryKey: ['flashTags'],
    queryFn: listFlashTags,
    staleTime: 60 * 1000,
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['flashNotes'] })
    void queryClient.invalidateQueries({ queryKey: ['flashTags'] })
    void queryClient.invalidateQueries({ queryKey: ['flashNote'] })
    void queryClient.invalidateQueries({ queryKey: ['noteRefs'] })
    void queryClient.invalidateQueries({ queryKey: ['noteCollections'] })
    void queryClient.invalidateQueries({ queryKey: ['noteCollection'] })
  }

  const openUrlNote = (noteId: number, edit = false) => {
    if (!onNotesSearchChange) return
    onNotesSearchChange({
      ...activeSearch,
      note: noteId,
      edit: edit ? true : undefined,
    })
  }

  const closeUrlNote = () => {
    if (!onNotesSearchChange) return
    onNotesSearchChange(
      { ...activeSearch, note: undefined, edit: undefined },
      { replace: true }
    )
  }

  const openNote = (note: FlashNote) => {
    if (urlDriven && note.id != null) {
      openUrlNote(note.id)
      return
    }
    setNoteTarget(note)
  }

  const activeNotesView =
    mode === 'notes' ? (notesSearch?.view ?? 'all') : 'all'
  const collectionsMode =
    mode === 'notes' && urlDriven && activeNotesView === 'collections'
  const activeCollectionId =
    urlDriven && notesSearch?.collection != null
      ? notesSearch.collection
      : null
  const collectionDetailQuery = useQuery({
    queryKey: ['noteCollection', activeCollectionId],
    queryFn: () => getNoteCollection(activeCollectionId as number),
    enabled: activeCollectionId != null,
  })
  const readerNoteId = urlDriven
    ? (notesSearch?.note ?? null)
    : (noteTarget?.id ?? null)
  const collectionContext: NoteReaderCollectionContext | undefined = (() => {
    const detail = collectionDetailQuery.data
    if (activeCollectionId == null || !detail || readerNoteId == null) {
      return undefined
    }
    const currentIndex = detail.chapters.findIndex(
      (chapter) => chapter.noteId === readerNoteId
    )
    if (currentIndex < 0) return undefined
    return {
      collectionId: detail.id,
      collectionTitle: detail.title,
      chapters: detail.chapters,
      currentIndex,
      onNavigate: (noteId: number) => openUrlNote(noteId),
    }
  })()

  const switchNotesView = (view: 'all' | 'collections') => {
    if (!onNotesSearchChange) return
    onNotesSearchChange({
      ...activeSearch,
      view,
      note: undefined,
      edit: undefined,
      collection: view === 'collections' ? activeSearch.collection : undefined,
    })
  }

  const selectCollection = (id: number | undefined) => {
    if (!onNotesSearchChange) return
    onNotesSearchChange({
      ...activeSearch,
      view: 'collections',
      collection: id,
      note: undefined,
      edit: undefined,
    })
  }

  const openCollectionNote = (noteId: number, collectionId: number) => {
    if (!onNotesSearchChange) return
    onNotesSearchChange({
      ...activeSearch,
      view: 'collections',
      collection: collectionId,
      note: noteId,
      edit: undefined,
    })
  }

  const createMutation = useMutation({
    mutationFn: addFlashNote,
    onSuccess: () => {
      toast.success('已记录')
      invalidate()
    },
  })
  const pinMutation = useMutation({
    mutationFn: (vars: { id: number; pinned: '0' | '1' }) =>
      pinFlashNote(vars.id, vars.pinned),
    onSuccess: invalidate,
  })
  const convertMutation = useMutation({
    mutationFn: convertFlashNote,
    onSuccess: () => {
      toast.success('已转为笔记')
      invalidate()
    },
  })
  const promoteWikiMutation = useMutation({
    mutationFn: (vars: { id: number; rootCode: string; rootName: string }) =>
      wikiPromoteFlash(vars.id, vars.rootCode),
    onSuccess: (res, vars) => {
      const file = res.path.split('/').pop()
      toast.success(
        `已提升到「${vars.rootName}」: raw/notes/${file}，可对话编译或在 Obsidian 处理`
      )
      setPromoteTarget(null)
      invalidate()
    },
  })
  const resyncMutation = useMutation({
    mutationFn: resyncFlashNote,
    onSuccess: () => {
      toast.success('已重新提交入库同步')
      invalidate()
    },
  })
  const deleteMutation = useMutation({
    mutationFn: deleteFlashNotes,
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidate()
    },
  })

  const handleCreate = async (draft: {
    content: string
    noteType: 'FLASH' | 'NOTE'
    ragSync: '0' | '1'
  }) => {
    try {
      await createMutation.mutateAsync({
        content: draft.content,
        noteType: draft.noteType,
        ragSync: draft.ragSync,
        source: 'manual',
      })
      return true
    } catch {
      // 失败原因由请求拦截器统一提示
      return false
    }
  }

  const handleToggleSelect = (note: FlashNote) => {
    if (note.id == null) return
    setSelectedIds((prev) =>
      prev.includes(note.id as number)
        ? prev.filter((id) => id !== note.id)
        : [...prev, note.id as number]
    )
  }

  const handleTagClick = (nextTag: string) => {
    setTag((prev) => (prev === nextTag ? '' : nextTag))
    if (scope === 'pinned') setScope('all')
  }

  return (
    <div className='flex h-svh min-h-0 flex-col bg-background text-foreground'>
      {/* 移动端顶栏(桌面端不保证,见 desktop-only 约定) */}
      <div className='flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden'>
        <SidebarTrigger className='text-muted-foreground' />
        <span className='text-sm font-medium'>{title}</span>
        <ThemeSwitch />
        <ModeSwitch target='console' />
      </div>

      <div className='hidden h-14 shrink-0 items-center justify-between px-4 md:flex'>
        <div className='flex items-center gap-2'>
          <SidebarTrigger
            variant='outline'
            aria-label='展开或收起侧边栏'
            className='size-8 rounded-lg border-border bg-background text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
          />
          <span className='text-sm font-medium'>{title}</span>
        </div>
        <div className='flex items-center gap-1'>
          <ThemeSwitch />
          <ModeSwitch target='console' />
        </div>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div className='mx-auto w-full max-w-[1100px] px-4 pt-4 pb-16 sm:px-6'>
          {mode === 'notes' && (
            <div className='mb-4 flex items-center justify-between gap-3'>
              <div className='flex items-center rounded-lg border border-border bg-card p-0.5'>
                <button
                  type='button'
                  onClick={() => switchNotesView('all')}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs transition-colors',
                    activeNotesView === 'all'
                      ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  全部笔记
                </button>
                <button
                  type='button'
                  onClick={() => switchNotesView('collections')}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs transition-colors',
                    activeNotesView === 'collections'
                      ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  专栏合集
                </button>
              </div>
            </div>
          )}

          {collectionsMode ? (
            <CollectionsWorkspace
              collectionId={activeCollectionId ?? undefined}
              onSelectCollection={selectCollection}
              onOpenNote={openCollectionNote}
            />
          ) : (
            <>
          <FlashComposer
            defaultNoteType={mode === 'notes' ? 'NOTE' : 'FLASH'}
            submitting={createMutation.isPending}
            onSubmit={handleCreate}
          />

          <div className='mt-5'>
            <FlashFilters
              scope={scope}
              onScopeChange={setScope}
              tag={tag}
              onTagChange={setTag}
              tags={tagsQuery.data ?? []}
              keyword={keywordInput}
              onKeywordChange={setKeywordInput}
              selecting={selecting}
              selectedCount={selectedIds.length}
              onToggleSelecting={() => {
                setSelecting((prev) => !prev)
                setSelectedIds([])
              }}
              onMerge={() => {
                if (selectedIds.length >= 2) setMergeOpen(true)
              }}
            />
          </div>

          <div className='mt-4'>
            <FlashList
              items={items}
              loading={notesQuery.isLoading}
              selectionMode={selecting}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onTagClick={handleTagClick}
              onEdit={setEditTarget}
              onPin={(note) =>
                pinMutation.mutate({
                  id: note.id as number,
                  pinned: note.pinned === '1' ? '0' : '1',
                })
              }
              onConvert={(note) => convertMutation.mutate(note.id as number)}
              onDelete={setDeleteTarget}
              onResync={(note) => resyncMutation.mutate(note.id as number)}
              onOpenNote={openNote}
              onOrganize={setOrganizeTarget}
              onPromoteWiki={setPromoteTarget}
            />
          </div>

          {notesQuery.hasNextPage && (
            <div className='mt-2 flex justify-center'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={notesQuery.isFetchingNextPage}
                onClick={() => void notesQuery.fetchNextPage()}
                className='h-8 rounded-lg px-4 text-xs'
              >
                {notesQuery.isFetchingNextPage ? '加载中…' : '加载更多'}
              </Button>
            </div>
          )}
            </>
          )}
        </div>
      </div>

      <FlashEditDialog
        key={editTarget?.id ?? 'none'}
        note={editTarget}
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null)
        }}
        onSaved={invalidate}
      />

      <FlashNoteDialog
        key={
          urlDriven
            ? `${notesSearch?.note ?? 'none'}:${notesSearch?.edit ? 'edit' : 'view'}`
            : (noteTarget?.id ?? 'none')
        }
        note={
          urlDriven
            ? (items.find((item) => item.id === notesSearch?.note) ?? null)
            : noteTarget
        }
        noteId={urlDriven ? (notesSearch?.note ?? null) : undefined}
        initialEditing={urlDriven ? Boolean(notesSearch?.edit) : false}
        open={urlDriven ? notesSearch?.note != null : noteTarget !== null}
        onOpenChange={(open) => {
          if (open) return
          if (urlDriven) closeUrlNote()
          else setNoteTarget(null)
        }}
        onSaved={invalidate}
        onDelete={(note) => {
          if (urlDriven) closeUrlNote()
          else setNoteTarget(null)
          setDeleteTarget(note)
        }}
        onTagClick={(nextTag) => {
          if (urlDriven) closeUrlNote()
          else setNoteTarget(null)
          handleTagClick(nextTag)
        }}
        onOrganize={(note) => {
          if (urlDriven) closeUrlNote()
          else setNoteTarget(null)
          setOrganizeTarget(note)
        }}
        onOpenNote={
          urlDriven
            ? (nextNoteId) => {
                openUrlNote(nextNoteId)
              }
            : undefined
        }
        collectionContext={collectionContext}
      />

      <FlashOrganizeDialog
        key={organizeTarget?.id ?? 'none'}
        open={organizeTarget !== null}
        note={organizeTarget}
        onOpenChange={(open) => {
          if (!open) setOrganizeTarget(null)
        }}
        onSaved={(updated) => {
          setOrganizeTarget(null)
          if (updated?.id != null) {
            if (urlDriven) openUrlNote(updated.id)
            else setNoteTarget(updated)
          }
          invalidate()
        }}
      />

      <FlashMergeDialog
        open={mergeOpen}
        ids={selectedIds}
        onOpenChange={(open) => {
          setMergeOpen(open)
          if (!open) {
            setSelecting(false)
            setSelectedIds([])
          }
        }}
        onSaved={invalidate}
      />

      <WikiRootPickDialog
        open={promoteTarget !== null}
        onOpenChange={(open) => !open && setPromoteTarget(null)}
        title='提升到 Wiki'
        description={
          <>
            把这条
            {promoteTarget && String(promoteTarget.noteType) === 'NOTE' ? '笔记' : '闪念'}
            原文写入所选根的{' '}
            <code className='rounded bg-muted px-1 text-[11px]'>raw/notes/</code>
            {' '}
            素材区。写入后可对话编译进 wiki，或在 Obsidian 处理。
          </>
        }
        confirmText='提升'
        loading={promoteWikiMutation.isPending}
        onConfirm={(root) => {
          if (promoteTarget?.id == null) return
          promoteWikiMutation.mutate({
            id: promoteTarget.id,
            rootCode: root.code,
            rootName: root.name,
          })
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除记录'
        desc={`确定删除这条${isFlashType(deleteTarget) ? '闪念' : '笔记'}吗?已入库的文档与检索索引会一并清理。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget?.id != null) {
            deleteMutation.mutate(deleteTarget.id)
          }
        }}
      />
    </div>
  )
}
