import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@/admin/compat/router'
import { ArrowLeft, ListPlus, Loader2, Plus, Save } from 'lucide-react'
import { toast } from 'sonner'
import {
  addMindMap,
  autoSaveMindMap,
  getMindMap,
  updateMindMap,
} from '@/admin/pw-api/mindmap'
import type { MindMap } from '@/admin/pw-api/types'
import { normalizeTags } from '@/admin/pw-lib/tags'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { Switch } from '@/admin/components/ui/switch'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import {
  MindMapViewer,
  type MindMapViewerHandle,
} from '@/admin/components/mind-map-viewer'
import { defaultMindMapData } from '@/admin/ported/mindmap/lib'
import { MindMapExportMenu } from './components/export-menu'

const DRAFT_PREFIX = 'pw-mindmap-draft:'
const TEMP_DRAFT_ID = 'new'
const AUTO_SAVE_DELAY = 1500

type DraftStatus = 'idle' | 'saving' | 'saved' | 'failed'

interface MindMapDraft {
  mapData: string
  title: string
  summary: string
  tags: string
  updatedAt: number
}

interface MindMapEditorProps {
  mapId?: number
}

/**
 * 思维导图编辑器入口:按 id 拉取详情,新建时使用单根节点默认数据。
 */
export function MindMapEditor({ mapId }: MindMapEditorProps) {
  const [createdMapId, setCreatedMapId] = useState<number | undefined>(
    undefined
  )
  const activeMapId = mapId ?? createdMapId
  const mapQuery = useQuery({
    queryKey: ['mindmap', activeMapId],
    queryFn: () => getMindMap(activeMapId as number),
    enabled: activeMapId != null,
  })
  const [newMapData] = useState(() => defaultMindMapData())

  if (activeMapId != null) {
    if (mapQuery.isLoading) {
      return (
        <div className='fixed inset-0 z-50 flex h-svh items-center justify-center bg-background'>
          <Loader2 className='size-5 animate-spin text-muted-foreground' />
        </div>
      )
    }
    if (!mapQuery.data) {
      return <EditorError message='思维导图不存在或已被删除' />
    }
    return (
      <MindMapEditorShell
        key={mapId ?? `autosave-${createdMapId}`}
        mapId={activeMapId}
        map={mapQuery.data}
        onMapCreated={setCreatedMapId}
      />
    )
  }

  return (
    <MindMapEditorShell
      mapId={undefined}
      onMapCreated={setCreatedMapId}
      map={{
        title: '未命名思维导图',
        summary: '',
        tags: '',
        mapData: newMapData,
        syncRag: '0',
        sortOrder: 0,
        nodeCount: 1,
      }}
    />
  )
}

function MindMapEditorShell({
  mapId,
  map,
  onMapCreated,
}: {
  mapId?: number
  map: MindMap
  onMapCreated?: (id: number) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const viewerRef = useRef<MindMapViewerHandle>(null)
  const [title, setTitle] = useState(map.title ?? '')
  const [summary, setSummary] = useState(map.summary ?? '')
  const [tags, setTags] = useState(map.tags ?? '')
  const [ragEnabled, setRagEnabled] = useState(map.syncRag === '1')
  const [ready, setReady] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<DraftStatus>('idle')
  const [recoveryDraft, setRecoveryDraft] = useState<MindMapDraft | null>(
    () => {
      const draft = readDraft(mapId)
      const server = makeDraft(
        map.mapData ?? defaultMindMapData(),
        map.title ?? '',
        map.summary ?? '',
        map.tags ?? ''
      )
      return draft && !sameDraftContent(draft, server) ? draft : null
    }
  )
  const [recoveryOpen, setRecoveryOpen] = useState(() => recoveryDraft !== null)
  const [fallbackData] = useState(() => defaultMindMapData())
  const autosaveTimerRef = useRef<number | null>(null)
  const requestIdRef = useRef(mapId)
  const pendingCreatedIdRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const savingExplicitRef = useRef(false)
  const explicitSaveQueuedRef = useRef(false)
  const draftStatusRef = useRef<DraftStatus>('idle')
  const pendingDraftRef = useRef<MindMapDraft | null>(null)
  const autosaveBusyRef = useRef(false)
  const autosaveAgainRef = useRef(false)
  const suppressDraftRef = useRef(recoveryDraft !== null)
  const recoveryActionRef = useRef<'recover' | 'discard' | null>(null)
  const initialServerData = map.mapData ?? fallbackData

  const initialFormRef = useRef({
    title: (map.title ?? '').trim(),
    summary: (map.summary ?? '').trim(),
    tags: normalizeTags(map.tags),
    rag: map.syncRag === '1',
  })
  const initialDataRef = useRef('')

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<MindMap>) =>
      requestIdRef.current != null
        ? updateMindMap(payload, true)
        : addMindMap(payload),
    onSuccess: (saved) => {
      if (saved?.id != null) {
        requestIdRef.current = saved.id
        queryClient.setQueryData(['mindmap', saved.id], saved)
      }
      void queryClient.invalidateQueries({ queryKey: ['mindmaps'] })
      toast.success(
        saved?.syncRag === '1' ? '已保存，正在同步至知识库' : '已保存'
      )
      if (pendingDraftRef.current === null) {
        removeDraft(saved?.id ?? requestIdRef.current)
        if (mapId == null) removeDraft(undefined)
        savingExplicitRef.current = false
        void navigate({ to: '/mindmap' })
      }
    },
    onError: () => {
      savingExplicitRef.current = false
      draftStatusRef.current = 'failed'
      setDraftStatus('failed')
    },
  })
  const { mutate: saveMutate, isPending: savePending } = saveMutation
  const autoSaveMutation = useMutation({
    mutationFn: (draft: MindMapDraft) =>
      autoSaveMindMap({
        id: requestIdRef.current,
        title: draft.title,
        summary: draft.summary,
        tags: draft.tags,
        mapData: draft.mapData,
        sortOrder: map.sortOrder ?? 0,
      }),
  })
  const { mutateAsync: autoSaveAsync } = autoSaveMutation

  const flushAutoSave = async (draft: MindMapDraft) => {
    if (autosaveBusyRef.current) {
      autosaveAgainRef.current = true
      return
    }
    autosaveBusyRef.current = true
    autosaveAgainRef.current = false
    try {
      const saved = await autoSaveAsync(draft)
      if (pendingDraftRef.current?.updatedAt === draft.updatedAt) {
        pendingDraftRef.current = null
        if (mountedRef.current) {
          setDraftStatus('saved')
          draftStatusRef.current = 'saved'
        }
        removeDraft(saved.id ?? requestIdRef.current)
        initialDataRef.current = draft.mapData
        initialFormRef.current = {
          title: draft.title,
          summary: draft.summary,
          tags: normalizeTags(draft.tags),
          rag: ragEnabled,
        }
      }
      if (saved.id != null && requestIdRef.current == null) {
        const oldKey = draftStorageKey(undefined)
        requestIdRef.current = saved.id
        queryClient.setQueryData(['mindmap', saved.id], saved)
        pendingCreatedIdRef.current = saved.id
        migrateDraft(oldKey, saved.id, pendingDraftRef.current ?? draft)
      }
      queryClient.setQueryData(['mindmap', saved.id], saved)
      void queryClient.invalidateQueries({ queryKey: ['mindmaps'] })
      if (
        pendingDraftRef.current === null &&
        pendingCreatedIdRef.current !== null
      ) {
        const createdId = pendingCreatedIdRef.current
        pendingCreatedIdRef.current = null
        onMapCreated?.(createdId)
        void navigate({
          to: '/mindmap/editor',
          search: { id: createdId },
          replace: true,
        })
      }
    } catch {
      if (savingExplicitRef.current) return
      if (mountedRef.current) {
        setDraftStatus('failed')
        draftStatusRef.current = 'failed'
      }
    } finally {
      autosaveBusyRef.current = false
      if (autosaveAgainRef.current && pendingDraftRef.current) {
        autosaveAgainRef.current = false
        window.setTimeout(() => {
          if (pendingDraftRef.current) {
            void flushAutoSave(pendingDraftRef.current)
          }
        }, 0)
      } else if (explicitSaveQueuedRef.current && mountedRef.current) {
        explicitSaveQueuedRef.current = false
        window.setTimeout(() => saveRef.current(), 0)
      }
    }
  }

  const storeDraft = (draft: MindMapDraft) => {
    const versionedDraft = {
      ...draft,
      updatedAt: Math.max(
        Date.now(),
        (pendingDraftRef.current?.updatedAt ?? 0) + 1
      ),
    }
    pendingDraftRef.current = versionedDraft
    writeDraft(requestIdRef.current, versionedDraft)
    setDraftStatus('saving')
    draftStatusRef.current = 'saving'
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current)
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null
      if (autosaveBusyRef.current) {
        autosaveAgainRef.current = true
        return
      }
      const latest = pendingDraftRef.current
      if (latest) void flushAutoSave(latest)
    }, AUTO_SAVE_DELAY)
  }

  const handleReady = useCallback(() => {
    window.setTimeout(() => setReady(true), 0)
    initialDataRef.current = viewerRef.current?.getDataString() ?? ''
    const serverDraft = makeDraft(
      initialDataRef.current || initialServerData,
      map.title ?? '',
      map.summary ?? '',
      map.tags ?? ''
    )
    const draft = readDraft(mapId)
    if (draft && sameDraftContent(draft, serverDraft)) {
      removeDraft(mapId)
      window.setTimeout(() => {
        setDraftStatus('saved')
        draftStatusRef.current = 'saved'
      }, 0)
      suppressDraftRef.current = false
    } else if (draft) {
      window.setTimeout(() => {
        setRecoveryDraft(draft)
        setRecoveryOpen(true)
      }, 0)
      suppressDraftRef.current = true
    } else {
      suppressDraftRef.current = false
      window.setTimeout(() => {
        setDraftStatus('idle')
        draftStatusRef.current = 'idle'
      }, 0)
    }
  }, [initialServerData, map.title, map.summary, map.tags, mapId])

  const handleMapChange = (data: import('mind-elixir').MindElixirData) => {
    if (suppressDraftRef.current) return
    const mapData = JSON.stringify(data)
    storeDraft(makeDraft(mapData, title, summary, tags))
  }

  const handleFormChange = (
    nextTitle: string,
    nextSummary: string,
    nextTags: string
  ) => {
    if (suppressDraftRef.current) return
    const currentData = viewerRef.current?.getDataString()
    if (!currentData) return
    storeDraft(makeDraft(currentData, nextTitle, nextSummary, nextTags))
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current)
      }
    }
  }, [])

  const isDirty = useCallback(() => {
    if (!ready) return false
    const currentData = viewerRef.current?.getDataString() ?? ''
    const dataChanged =
      initialDataRef.current !== '' && currentData !== initialDataRef.current
    const formChanged =
      title.trim() !== initialFormRef.current.title ||
      summary.trim() !== initialFormRef.current.summary ||
      normalizeTags(tags) !== initialFormRef.current.tags ||
      ragEnabled !== initialFormRef.current.rag
    return dataChanged || formChanged
  }, [ready, title, summary, tags, ragEnabled])

  const handleSave = useCallback(() => {
    if (!viewerRef.current || savePending) {
      return
    }
    if (autosaveBusyRef.current) {
      explicitSaveQueuedRef.current = true
      pendingDraftRef.current = makeDraft(
        viewerRef.current.getDataString(),
        title,
        summary,
        tags
      )
      writeDraft(requestIdRef.current, pendingDraftRef.current)
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current)
        autosaveTimerRef.current = null
      }
      toast.info('正在完成自动保存，随后继续提交并同步知识库')
      return
    }
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      toast.error('请填写导图标题')
      return
    }
    const mapData = viewerRef.current.getDataString()
    if (!mapData) {
      toast.error('导图尚未就绪，请稍后重试')
      return
    }
    viewerRef.current.flushChanges()
    savingExplicitRef.current = true
    pendingDraftRef.current = null
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }
    const payload: Partial<MindMap> = {
      id: requestIdRef.current,
      title: trimmedTitle,
      summary: summary.trim(),
      tags: normalizeTags(tags),
      mapData,
      syncRag: ragEnabled ? '1' : '0',
      sortOrder: map.sortOrder ?? 0,
    }
    saveMutate(payload)
  }, [map.sortOrder, ragEnabled, saveMutate, savePending, summary, tags, title])

  const recoverDraft = () => {
    if (!recoveryDraft) return
    suppressDraftRef.current = true
    setTitle(recoveryDraft.title)
    setSummary(recoveryDraft.summary)
    setTags(recoveryDraft.tags)
    viewerRef.current?.replaceData(recoveryDraft.mapData)
    writeDraft(requestIdRef.current, recoveryDraft)
    recoveryActionRef.current = 'recover'
    setRecoveryOpen(false)
    setDraftStatus('failed')
    draftStatusRef.current = 'failed'
    window.setTimeout(() => {
      suppressDraftRef.current = false
      storeDraft(recoveryDraft)
    }, 0)
  }

  const discardDraft = () => {
    removeDraft(requestIdRef.current)
    setRecoveryDraft(null)
    setRecoveryOpen(false)
    suppressDraftRef.current = false
    setDraftStatus('idle')
    draftStatusRef.current = 'idle'
  }

  const closeRecovery = (open: boolean) => {
    setRecoveryOpen(open)
    if (open) return
    if (!open && recoveryActionRef.current === 'recover') {
      recoveryActionRef.current = null
      return
    }
    if (!open && recoveryDraft) {
      recoveryActionRef.current = 'discard'
      discardDraft()
      recoveryActionRef.current = null
    }
  }

  const saveRef = useRef(handleSave)
  const dirtyRef = useRef(isDirty)
  useEffect(() => {
    saveRef.current = handleSave
  }, [handleSave])
  useEffect(() => {
    dirtyRef.current = isDirty
  }, [isDirty])

  // Ctrl+S 保存;Ctrl+Y 在非输入框内重做(Ctrl+Z 交给 Mind Elixir)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveRef.current()
        return
      }
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'y'
      ) {
        const target = event.target as HTMLElement | null
        const inField =
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target?.isContentEditable
        if (!inField) {
          event.preventDefault()
          viewerRef.current?.redo()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // 刷新/关闭页面前提示未保存修改
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (
        dirtyRef.current() ||
        draftStatusRef.current === 'saving' ||
        draftStatusRef.current === 'failed'
      ) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const requestLeave = () => {
    if (
      dirtyRef.current() ||
      draftStatusRef.current === 'saving' ||
      draftStatusRef.current === 'failed'
    ) {
      setLeaveOpen(true)
      return
    }
    void navigate({ to: '/mindmap' })
  }

  const discardAndLeave = () => {
    setLeaveOpen(false)
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }
    removeDraft(requestIdRef.current)
    void navigate({ to: '/mindmap' })
  }

  return (
    <div className='fixed inset-0 z-50 flex h-svh flex-col bg-background text-foreground'>
      <header className='flex h-14 shrink-0 items-center gap-3 border-b border-border px-4'>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-8 text-muted-foreground'
          onClick={requestLeave}
          aria-label='返回列表'
        >
          <ArrowLeft className='size-4' />
        </Button>
        <Input
          value={title}
          maxLength={200}
          onChange={(e) => {
            setTitle(e.target.value)
            handleFormChange(e.target.value, summary, tags)
          }}
          placeholder='未命名思维导图'
          className='h-9 max-w-md border-transparent bg-transparent px-2 text-base font-semibold shadow-none focus-visible:border-border'
        />
        <div className='ms-auto flex items-center gap-3'>
          <div className='flex items-center gap-2'>
            <Switch
              id='mindmap-rag-sync'
              checked={ragEnabled}
              onCheckedChange={setRagEnabled}
            />
            <Label
              htmlFor='mindmap-rag-sync'
              className='text-xs text-muted-foreground'
            >
              同步至知识库 RAG
            </Label>
          </div>
          <Button
            type='button'
            onClick={handleSave}
            disabled={!ready || savePending}
            className='h-9 gap-2 rounded-lg bg-zinc-950 px-4 text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {savePending ? (
              <Loader2 className='size-4 animate-spin' />
            ) : (
              <Save className='size-4' />
            )}
            保存
            <kbd className='ml-1 hidden rounded border border-white/25 px-1.5 py-0.5 font-mono text-[10px] font-normal text-white/80 lg:inline dark:border-zinc-950/20 dark:text-zinc-600'>
              Ctrl S
            </kbd>
          </Button>
        </div>
      </header>

      <div className='flex h-11 shrink-0 items-center gap-2 border-b border-border px-4'>
        <Input
          value={summary}
          maxLength={500}
          onChange={(e) => {
            setSummary(e.target.value)
            handleFormChange(title, e.target.value, tags)
          }}
          placeholder='简短描述/摘要'
          className='h-8 w-64 text-xs'
        />
        <Input
          value={tags}
          maxLength={500}
          onChange={(e) => {
            setTags(e.target.value)
            handleFormChange(title, summary, e.target.value)
          }}
          placeholder='标签,逗号分隔'
          className='h-8 w-56 text-xs'
        />
        <ToolButton
          label='子节点'
          onClick={() => viewerRef.current?.addChild()}
        >
          <Plus className='size-4' />
        </ToolButton>
        <ToolButton
          label='同级节点'
          onClick={() => viewerRef.current?.addSibling()}
        >
          <ListPlus className='size-4' />
        </ToolButton>
        <MindMapExportMenu
          handle={viewerRef}
          title={title.trim() || '思维导图'}
          summary={summary}
          tags={tags}
          disabled={!ready}
        />
        <Badge
          variant='outline'
          className='ms-auto rounded-full text-[11px] font-normal text-muted-foreground'
        >
          {draftStatus === 'saving'
            ? '自动保存中'
            : draftStatus === 'saved'
              ? '已自动保存'
              : draftStatus === 'failed'
                ? '保存失败 · 已暂存本地'
                : '本地草稿就绪'}
        </Badge>
        <span className='hidden text-[11px] text-muted-foreground xl:inline'>
          Tab 子节点 · Enter 同级 · Ctrl+Z 撤销 · Ctrl+S 保存
        </span>
      </div>

      <div className='relative min-h-0 flex-1 overflow-hidden'>
        <MindMapViewer
          ref={viewerRef}
          data={map.mapData ?? fallbackData}
          editable
          onReady={handleReady}
          onChange={handleMapChange}
          fileName={title.trim() || '思维导图'}
          outlineMeta={{ summary, tags }}
          className='min-h-0'
        />
      </div>

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title='放弃未保存的修改？'
        desc='当前导图有未保存的修改，离开后这些修改会丢失。'
        confirmText='放弃并离开'
        cancelBtnText='继续编辑'
        destructive
        handleConfirm={() => {
          discardAndLeave()
        }}
      />
      <ConfirmDialog
        open={recoveryOpen}
        onOpenChange={closeRecovery}
        title='发现尚未同步的本地草稿'
        desc='本地草稿与云端版本不同。你可以恢复最近编辑内容，或丢弃草稿继续使用云端版本。'
        confirmText='恢复本地草稿'
        cancelBtnText='丢弃草稿'
        disabled={!ready}
        handleConfirm={recoverDraft}
      />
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
    <Button
      type='button'
      variant='ghost'
      size='sm'
      className='h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground shadow-none'
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {children}
      <span className='hidden lg:inline'>{label}</span>
    </Button>
  )
}

function makeDraft(
  mapData: string,
  title: string,
  summary: string,
  tags: string
): MindMapDraft {
  return {
    mapData,
    title: title.trim(),
    summary: summary.trim(),
    tags: normalizeTags(tags),
    updatedAt: Date.now(),
  }
}

function draftStorageKey(mapId?: number): string {
  return `${DRAFT_PREFIX}${mapId ?? TEMP_DRAFT_ID}`
}

function readDraft(mapId?: number): MindMapDraft | null {
  try {
    const raw = window.localStorage.getItem(draftStorageKey(mapId))
    if (!raw) return null
    const value = JSON.parse(raw) as MindMapDraft
    return value && typeof value.mapData === 'string' ? value : null
  } catch {
    return null
  }
}

function writeDraft(mapId: number | undefined, draft: MindMapDraft) {
  try {
    window.localStorage.setItem(draftStorageKey(mapId), JSON.stringify(draft))
  } catch {
    // 浏览器存储空间不足时,服务端自动保存仍继续工作。
  }
}

function removeDraft(mapId?: number) {
  try {
    window.localStorage.removeItem(draftStorageKey(mapId))
  } catch {
    // 忽略私密模式或存储受限环境。
  }
}

function migrateDraft(oldKey: string, mapId: number, draft: MindMapDraft) {
  writeDraft(mapId, draft)
  try {
    window.localStorage.removeItem(oldKey)
  } catch {
    // 新草稿已写入正式 key,清除旧 key 失败不会导致重复创建。
  }
}

function sameDraftContent(left: MindMapDraft, right: MindMapDraft): boolean {
  return (
    left.mapData === right.mapData &&
    left.title.trim() === right.title.trim() &&
    left.summary.trim() === right.summary.trim() &&
    normalizeTags(left.tags) === normalizeTags(right.tags)
  )
}

function EditorError({ message }: { message: string }) {
  const navigate = useNavigate()
  return (
    <div className='fixed inset-0 z-50 flex h-svh flex-col items-center justify-center gap-3 bg-background'>
      <p className='text-sm text-muted-foreground'>{message}</p>
      <Button
        type='button'
        variant='outline'
        onClick={() => void navigate({ to: '/mindmap' })}
      >
        <ArrowLeft className='size-4' />
        返回列表
      </Button>
    </div>
  )
}
