import { useEffect, useState } from 'react'
import { useNavigate } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteImageTasks,
  generateImages,
  listImageTasks,
  type ImageTask,
} from '@/admin/pw-api/imagegen'
import { getAiRuntimeOptions } from '@/admin/pw-api/ai-models'
import { isRunningStatus } from '@/admin/ported/imagegen/lib'
import { GalleryCard } from '@/admin/ported/imagegen/gallery/components/gallery-card'
import { TaskPreviewDialog } from '@/admin/ported/imagegen/components/task-preview-dialog'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'success', label: '已完成' },
  { value: 'running', label: '生成中' },
  { value: 'failed', label: '失败' },
]

const TYPE_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 't2i', label: '文生图' },
  { value: 'i2i', label: '图生图' },
]

/**
 * 作品画廊（全宽历史陈列馆）:状态/类型筛选 + 提示词搜索 + 无边框高密度网格;
 * 「做同款」「设为参考图」经 URL 参数跳回工作台回填。
 */
export function ImageGenGallery() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [keywordInput, setKeywordInput] = useState('')
  const [prompt, setPrompt] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 20 })
  const [previewTask, setPreviewTask] = useState<ImageTask | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ImageTask | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setPrompt(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const modelsQuery = useQuery({
    queryKey: ['aiRuntimeOptions', 'image_generate'],
    queryFn: () => getAiRuntimeOptions('image_generate'),
    staleTime: 0,
  })

  const tasksQuery = useQuery({
    queryKey: ['imageTasks', pagination, statusFilter, typeFilter, prompt],
    queryFn: () =>
      listImageTasks({
        ...pagination,
        status: statusFilter === 'all' ? undefined : statusFilter,
        hasReference: typeFilter === 'all' ? undefined : typeFilter === 'i2i',
        prompt: prompt || undefined,
      }),
    placeholderData: (prev) => prev,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      return rows.some((row) => isRunningStatus(row.status)) ? 2000 : false
    },
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['imageTasks'] })
    void queryClient.invalidateQueries({ queryKey: ['imageTasksTotal'] })
    // 工作台画布按批次缓存，删除作品后同步失效，避免返回工作台仍显示已删图
    void queryClient.invalidateQueries({ queryKey: ['imageBatch'] })
  }

  const generateMutation = useMutation({
    mutationFn: generateImages,
    onSuccess: () => {
      toast.success('已重新提交生成任务')
      invalidate()
    },
  })

  /** 失败卡重试：按原参数直接重新提交（原模型在线时） */
  const retry = (task: ImageTask) => {
    const models = modelsQuery.data?.models ?? []
    const model = models.find((m) => m.id === task.modelConfigId)
    if (!model) {
      toast.error('原模型已下线，请在卡片悬停里使用「做同款」回填后重新生成')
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

  /** 做同款：跳工作台回填模型/尺寸/提示词/参考图（原模型下线则不带 modelId) */
  const remake = (task: ImageTask) => {
    const models = modelsQuery.data?.models ?? []
    const model = models.find((m) => m.id === task.modelConfigId)
    if (!model) {
      toast.info('原模型已下线，将切换默认模型')
    }
    void navigate({
      to: '/imagegen',
      search: {
        prompt: task.prompt,
        size: task.size || undefined,
        ...(model ? { modelId: model.id } : {}),
        ...(task.referenceOssKey ? { refKey: task.referenceOssKey } : {}),
      },
    })
  }

  /** 设为参考图：跳工作台仅填入参考图槽（自动切支持参考图的模型） */
  const setAsReference = (task: ImageTask) => {
    if (!task.ossKey) return
    void navigate({
      to: '/imagegen',
      search: { setRefKey: task.ossKey },
    })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteImageTasks(id),
    onSuccess: () => {
      toast.success('已删除')
      setPreviewTask(null)
      setDeleteTarget(null)
      invalidate()
    },
  })

  const rows = tasksQuery.data?.rows ?? []
  const total = tasksQuery.data?.total ?? 0

  return (
    <PageShell
      fluid
      title='作品画廊'
      description='全宽历史陈列：浏览、搜索与管理生成作品'
    >
      <div className='flex min-h-[calc(100vh-140px)] flex-col justify-between gap-4'>
        <div className='grid gap-4'>
          {/* 顶部筛选与搜索条 */}
          <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
            <div className='flex items-center gap-1.5'>
              {STATUS_FILTERS.map((f) => (
                <Button
                  key={f.value}
                  type='button'
                  size='sm'
                  variant='outline'
                  className={cn(
                    'rounded-full',
                    statusFilter === f.value
                      ? 'border-foreground bg-foreground text-background hover:bg-foreground hover:text-background'
                      : 'text-muted-foreground'
                  )}
                  onClick={() => {
                    setStatusFilter(f.value)
                    setPagination((p) => ({ ...p, pageNum: 1 }))
                  }}
                >
                  {f.label}
                </Button>
              ))}
            </div>
            <div className='flex items-center gap-1.5'>
              {TYPE_FILTERS.map((f) => (
                <Button
                  key={f.value}
                  type='button'
                  size='sm'
                  variant='outline'
                  className={cn(
                    'rounded-full',
                    typeFilter === f.value
                      ? 'border-foreground bg-foreground text-background hover:bg-foreground hover:text-background'
                      : 'text-muted-foreground'
                  )}
                  onClick={() => {
                    setTypeFilter(f.value)
                    setPagination((p) => ({ ...p, pageNum: 1 }))
                  }}
                >
                  {f.label}
                </Button>
              ))}
            </div>
            <div className='ms-auto flex items-center gap-2'>
              <Input
                placeholder='搜索提示词'
                className='w-56'
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && setPrompt(keywordInput.trim())}
              />
              <Button
                variant='outline'
                size='icon'
                className='size-8'
                disabled={tasksQuery.isFetching}
                onClick={() => void tasksQuery.refetch()}
                aria-label='刷新'
              >
                <RotateCcw
                  className={cn(tasksQuery.isFetching && 'animate-spin')}
                />
              </Button>
            </div>
          </div>

          {/* 全宽呼吸感网格 */}
          {tasksQuery.isLoading ? (
            <div className='flex h-40 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
              加载中…
            </div>
          ) : rows.length === 0 ? (
            <div className='flex h-40 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-card text-sm text-muted-foreground'>
              <Search className='size-4' />
              没有符合条件的作品
            </div>
          ) : (
            <div className='grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'>
              {rows.map((task) => (
                <GalleryCard
                  key={task.id}
                  task={task}
                  onOpen={setPreviewTask}
                  onRemake={remake}
                  onSetReference={setAsReference}
                  onRetry={retry}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          )}
        </div>

        <ServerPagination
          total={total}
          pageNum={pagination.pageNum}
          pageSize={pagination.pageSize}
          pageSizeOptions={[20, 40, 60]}
          disabled={tasksQuery.isFetching}
          onPageChange={(pageNum) => setPagination((p) => ({ ...p, pageNum }))}
          onPageSizeChange={(pageSize) =>
            setPagination({ pageNum: 1, pageSize })
          }
        />
      </div>

      {/* 成功图预览弹窗（重新生成 = 按原参数重提交） */}
      <TaskPreviewDialog
        task={previewTask}
        onClose={() => setPreviewTask(null)}
        onRegenerate={(task) => {
          setPreviewTask(null)
          retry(task)
        }}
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
    </PageShell>
  )
}
