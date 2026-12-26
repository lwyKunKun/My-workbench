import { useState } from 'react'
import { Link } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteImageTasks,
  generateImages,
  listImageTasks,
  type ImageGenerateParams,
  type ImageTask,
} from '@/admin/pw-api/imagegen'
import { getAiRuntimeOptions } from '@/admin/pw-api/ai-models'
import {
  isRunningStatus,
  splitSizes,
  type WorkspaceSearch,
} from '@/admin/ported/imagegen/lib'
import { GenerateDock, type DockReference } from '@/admin/ported/imagegen/components/generate-dock'
import { CanvasStage } from '@/admin/ported/imagegen/components/canvas-stage'
import { TaskPreviewDialog } from '@/admin/ported/imagegen/components/task-preview-dialog'
import { Header } from '@/admin/components/layout/header'
import { Main } from '@/admin/components/layout/main'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { Search } from '@/admin/components/search'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'

/**
 * 绘画工作台（沉浸式创作台）:上方极简状态栏 + 中央当次批次画布 + 底部指令坞。
 * 只关注"当次创作":批次号 = 本会话提交返回 ?? 最近一次批次（刷新不丢当次画面）;
 * 历史浏览与管理在「作品画廊」页。
 *
 * 跨页回填（画廊「做同款」/「设为参考图」)通过 URL search 传入,
 * 在 useState initializer 中一次性消费，全程无 effect 写状态。
 */
export function ImageGenWorkspace({
  initial,
}: {
  initial: WorkspaceSearch
}) {
  const queryClient = useQueryClient()
  const initRefKey = initial.refKey ?? initial.setRefKey

  const [modelIdChoice, setModelIdChoice] = useState(() => {
    if (initial.modelId != null) return String(initial.modelId)
    // 「设为参考图」且未指定模型：派生到第一个支持参考图的模型
    return initial.setRefKey ? 'AUTO_REF' : ''
  })
  const [prompt, setPrompt] = useState(initial.prompt ?? '')
  const [sizeChoice, setSizeChoice] = useState(initial.size ?? '')
  const [count, setCount] = useState(1)
  const [reference, setReference] = useState<DockReference | null>(
    initRefKey ? { fileName: initRefKey, url: '' } : null
  )
  const [submittedBatchNo, setSubmittedBatchNo] = useState<string | null>(null)
  const [previewTask, setPreviewTask] = useState<ImageTask | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ImageTask | null>(null)

  const modelsQuery = useQuery({
    queryKey: ['aiRuntimeOptions', 'image_generate'],
    queryFn: () => getAiRuntimeOptions('image_generate'),
    staleTime: 0,
  })
  const totalQuery = useQuery({
    queryKey: ['imageTasksTotal'],
    queryFn: () => listImageTasks({ pageNum: 1, pageSize: 1 }),
    placeholderData: (prev) => prev,
  })

  const models = modelsQuery.data?.models ?? []
  const defaultModelId = modelsQuery.data?.defaultModelId ?? null

  // 模型选择派生:AUTO_REF → 第一个支持参考图的启用模型;'' → 默认模型
  const resolvedModelId =
    (() => {
      const fallbackId =
        defaultModelId != null &&
        models.some((m) => m.id === defaultModelId)
          ? String(defaultModelId)
          : models[0]
            ? String(models[0].id)
            : ''
      if (modelIdChoice === 'AUTO_REF') {
        const preferred = models.find(
          (m) => m.id === defaultModelId && m.spec.supportReference === '1'
        )
        if (preferred) return String(preferred.id)
        const supported = models.find(
          (m) => m.spec.supportReference === '1'
        )
        return supported ? String(supported.id) : fallbackId
      }
      if (modelIdChoice === '') return fallbackId
      return models.some((m) => String(m.id) === modelIdChoice)
        ? modelIdChoice
        : fallbackId
    })()
  const selected = models.find((m) => String(m.id) === resolvedModelId)
  const sizeOptions = splitSizes(selected?.spec.sizes)
  const size = sizeOptions.includes(sizeChoice)
    ? sizeChoice
    : (selected?.spec.defaultSize ?? '')

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['imageTasksTotal'] })
  }

  const generateMutation = useMutation({
    mutationFn: generateImages,
    onSuccess: (tasks) => {
      toast.success(`已提交 ${tasks.length} 个生成任务`)
      // 画布切到当次批次；张数复位便于下一次调整
      setSubmittedBatchNo(tasks[0]?.batchNo ?? null)
      setCount(1)
      invalidate()
    },
  })

  // 画布只展示本次会话提交的批次，刷新后回到空态，历史在作品画廊
  const activeBatchNo = submittedBatchNo

  const batchQuery = useQuery({
    queryKey: ['imageBatch', activeBatchNo],
    queryFn: () => listImageTasks({ batchNo: activeBatchNo!, pageNum: 1, pageSize: 10 }),
    enabled: activeBatchNo != null,
    placeholderData: (prev) => prev,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      return rows.some((row) => isRunningStatus(row.status)) ? 2000 : false
    },
  })

  const handleModelChange = (value: string) => {
    setModelIdChoice(value)
    setSizeChoice('')
    setCount(1)
    // 切到不支持参考图的模型时清空参考图，避免提交被拒
    const model = models.find((m) => String(m.id) === value)
    if (model && model.spec.supportReference !== '1') setReference(null)
  }

  const handleSubmit = () => {
    if (!selected) {
      toast.error('请先选择模型')
      return
    }
    if (!prompt.trim()) {
      toast.error('请输入提示词')
      return
    }
    if (reference && selected.spec.supportReference !== '1') {
      toast.error('当前模型不支持参考图，请切换模型或移除参考图')
      return
    }
    const params: ImageGenerateParams = {
      modelId: selected.id,
      prompt: prompt.trim(),
      size: size || undefined,
      count,
      referenceOssKey: reference?.fileName || undefined,
    }
    generateMutation.mutate(params)
  }

  /** 失败重试：按原参数直接重新提交 */
  const resubmit = (task: ImageTask) => {
    const model = models.find((m) => m.id === task.modelConfigId)
    if (!model) {
      toast.error('原模型已下线，请到作品画廊使用「做同款」回填后重新生成')
      return
    }
    generateMutation.mutate({
      modelId: model.id,
      prompt: task.prompt,
      size: task.size || undefined,
      count: 1,
      referenceOssKey: task.referenceOssKey || undefined,
    })
  }

  /** 成图 → 参考图槽（当前模型不支持时自动切到第一个支持参考图的模型） */
  const useAsReference = (task: ImageTask) => {
    if (!task.ossKey) return
    if (!selected || selected.spec.supportReference !== '1') {
      const supported = models.find(
        (m) => m.spec.supportReference === '1'
      )
      if (!supported) {
        toast.error('当前没有支持参考图的可用模型，请先在模型中心配置')
        return
      }
      setModelIdChoice(String(supported.id))
      setSizeChoice('')
      toast.info(`已切换至 ${supported.displayName}`)
    }
    setReference({ fileName: task.ossKey, url: task.ossUrl ?? '' })
    toast.success('已作为参考图，可继续迭代生成')
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteImageTasks(id),
    onSuccess: () => {
      toast.success('已删除')
      setPreviewTask(null)
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['imageBatch'] })
      invalidate()
    },
  })

  const total = totalQuery.data?.total ?? 0
  const batchTasks = activeBatchNo ? (batchQuery.data?.rows ?? []) : []

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <NoticeBell />
        <ThemeSwitch />
      </Header>

      <Main
        fluid
        className='flex h-[calc(100vh-64px)] flex-col overflow-hidden pt-4'
      >
        {/* 顶部极简状态栏 */}
        <div className='flex shrink-0 items-center justify-between gap-3'>
          <div>
            <h1 className='text-lg font-semibold tracking-tight'>绘画工作台</h1>
            <p className='text-xs text-muted-foreground'>
              沉浸式创作台：下方指令坞提交，画布实时呈现当次生成
            </p>
          </div>
          <Link
            to='/imagegen/gallery'
            className='inline-flex items-center gap-1 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground'
          >
            进入作品画廊（共 {total} 张）
            <ArrowRight className='size-4' />
          </Link>
        </div>

        {/* 中央主展示画布 */}
        <div className='mt-3 flex min-h-0 flex-1 flex-col'>
          <CanvasStage
            loading={activeBatchNo != null && batchQuery.isLoading && !batchQuery.data}
            tasks={batchTasks}
            onOpen={setPreviewTask}
            onUseAsReference={useAsReference}
            onRetry={resubmit}
            onPreset={setPrompt}
          />
        </div>

        {/* 底部悬浮指令坞 */}
        <div className='mt-3 shrink-0 pb-2'>
          <GenerateDock
            selected={selected}
            models={models}
            modelsLoading={modelsQuery.isLoading}
            emptyHint={modelsQuery.data?.message}
            submitting={generateMutation.isPending}
            modelId={resolvedModelId}
            onModelChange={handleModelChange}
            prompt={prompt}
            onPromptChange={setPrompt}
            size={size}
            onSizeChange={setSizeChoice}
            count={count}
            onCountChange={setCount}
            reference={reference}
            onReferenceChange={setReference}
            onSubmit={handleSubmit}
          />
        </div>
      </Main>

      <TaskPreviewDialog
        task={previewTask}
        onClose={() => setPreviewTask(null)}
        onRegenerate={resubmit}
        onDelete={setDeleteTarget}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除生成记录'
        desc='删除后仅清理该图片文件与记录，历史参考图不受影响。'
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
    </>
  )
}
