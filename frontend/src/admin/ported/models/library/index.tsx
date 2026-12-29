import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleAlert,
  CircleCheck,
  Pencil,
  Plus,
  Radar,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  changeAiModelStatus,
  changeAiProviderStatus,
  deleteAiModel,
  deleteAiProvider,
  getAiMeta,
  listAiModels,
  listAiProviders,
  reasoningEffortShortLabel,
  type AiModel,
  type AiProvider,
} from '@/admin/pw-api/ai-models'
import { splitSizes } from '@/admin/ported/models/library/spec-utils'
import { ProviderDialog } from './components/provider-dialog'
import { ModelDialog } from './components/model-dialog'
import { ModelWatchDialog } from './components/model-watch-dialog'
import { getUnreadModelReleases } from '@/admin/pw-api/model-watch'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'

/**
 * 模型与供应商:上半部分管理供应商接入状态,下半部分是独立模型库。
 * 模型不再带全局默认标记,默认使用方在「功能模型」中配置。
 */
export function AiModelLibrary() {
  const queryClient = useQueryClient()
  const [providerDialogOpen, setProviderDialogOpen] = useState(false)
  const [editProvider, setEditProvider] = useState<AiProvider | null>(null)
  const [deleteProvider, setDeleteProvider] = useState<AiProvider | null>(null)
  const [modelDialogOpen, setModelDialogOpen] = useState(false)
  const [watchDialogOpen, setWatchDialogOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()

  // 支持通过 /admin/models/library?releases=1 直接打开「模型上新」弹窗（站内铃铛推送点击跳转）
  useEffect(() => {
    if (searchParams.get('releases') === '1') setWatchDialogOpen(true)
  }, [searchParams])

  const handleWatchOpenChange = (next: boolean) => {
    setWatchDialogOpen(next)
    if (!next && searchParams.get('releases') != null) {
      const params = new URLSearchParams(searchParams)
      params.delete('releases')
      setSearchParams(params, { replace: true })
    }
  }

  const watchUnreadQuery = useQuery({
    queryKey: ['modelWatchUnread'],
    queryFn: getUnreadModelReleases,
    staleTime: 30_000,
  })
  const watchUnreadCount = watchUnreadQuery.data?.count ?? 0
  const [editModelId, setEditModelId] = useState<number | null>(null)
  const [deleteModel, setDeleteModel] = useState<AiModel | null>(null)
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [providerFilter, setProviderFilter] = useState('all')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const metaQuery = useQuery({ queryKey: ['aiMeta'], queryFn: getAiMeta })
  const providersQuery = useQuery({
    queryKey: ['aiProviders'],
    queryFn: () => listAiProviders(),
  })
  const modelsQuery = useQuery({
    queryKey: ['aiModels', pagination, typeFilter, providerFilter, keyword],
    queryFn: () =>
      listAiModels({
        ...pagination,
        modelType: typeFilter === 'all' ? undefined : typeFilter,
        providerCode: providerFilter === 'all' ? undefined : providerFilter,
        keyword: keyword || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['aiProviders'] })
    void queryClient.invalidateQueries({ queryKey: ['aiModels'] })
    void queryClient.invalidateQueries({ queryKey: ['aiFeatures'] })
    void queryClient.invalidateQueries({ queryKey: ['aiRuntimeOptions'] })
    void queryClient.invalidateQueries({ queryKey: ['aiModel'] })
    void queryClient.invalidateQueries({ queryKey: ['aiProvider'] })
  }

  const providerStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      changeAiProviderStatus(id, status),
    onSuccess: () => {
      toast.success('供应商状态已更新')
      invalidate()
    },
  })
  const modelStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      changeAiModelStatus(id, status),
    onSuccess: () => {
      toast.success('模型状态已更新')
      invalidate()
    },
  })
  const deleteProviderMutation = useMutation({
    mutationFn: (id: number) => deleteAiProvider(id),
    onSuccess: () => {
      toast.success('供应商已删除')
      setDeleteProvider(null)
      invalidate()
    },
  })
  const deleteModelMutation = useMutation({
    mutationFn: (id: number) => deleteAiModel(id),
    onSuccess: () => {
      toast.success('模型已删除')
      setDeleteModel(null)
      invalidate()
    },
  })

  const providers = providersQuery.data ?? []
  const rows = modelsQuery.data?.rows ?? []
  const total = modelsQuery.data?.total ?? 0
  const typeLabel = (code: string) =>
    metaQuery.data?.types.find((t) => t.code === code)?.label ?? code

  const openCreateProvider = () => {
    setEditProvider(null)
    setProviderDialogOpen(true)
  }
  const openEditProvider = (provider: AiProvider) => {
    setEditProvider(provider)
    setProviderDialogOpen(true)
  }
  const openCreateModel = () => {
    setEditModelId(null)
    setModelDialogOpen(true)
  }
  const openEditModel = (id: number) => {
    setEditModelId(id)
    setModelDialogOpen(true)
  }

  const resetFilters = () => {
    setKeywordInput('')
    setKeyword('')
    setTypeFilter('all')
    setProviderFilter('all')
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='模型与供应商'
      description='供应商维护协议、地址与密钥引用路径;模型独立入库,供各 AI 功能挑选绑定'
      actions={
        <div className='flex flex-wrap items-center justify-end gap-2'>
          <Button
            variant='outline'
            size='sm'
            className='relative border-border/80 bg-background hover:border-border'
            onClick={() => setWatchDialogOpen(true)}
          >
            <Radar />
            模型上新
            {watchUnreadCount > 0 && (
              <span className='ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white'>
                {watchUnreadCount > 99 ? '99+' : watchUnreadCount}
              </span>
            )}
          </Button>
          <Button
            variant='outline'
            size='sm'
            className='border-border/80 bg-background hover:border-border'
            onClick={openCreateProvider}
          >
            <Plus />
            新增供应商
          </Button>
          <Button size='sm' onClick={openCreateModel}>
            <Plus />
            新增模型
          </Button>
        </div>
      }
    >
      {/* 供应商接入 */}
      <div className='space-y-3'>
        <div className='flex items-center justify-between'>
          <div>
            <h2 className='text-sm font-medium'>供应商接入</h2>
            <p className='text-xs text-muted-foreground'>
              密钥只在 Nacos 中保存,这里仅显示是否已配置;支持新增多个 OpenAI
              兼容对话供应商
            </p>
          </div>
        </div>
        {providersQuery.isLoading ? (
          <div className='flex h-24 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
            加载中…
          </div>
        ) : providers.length === 0 ? (
          <div className='flex h-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-sm text-muted-foreground'>
            还没有供应商,点击右上角「新增供应商」接入
          </div>
        ) : (
          <div className='grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3'>
            {providers.map((p) => (
              <div
                key={p.id}
                className='rounded-xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              >
                <div className='flex items-start gap-2'>
                  {p.configured ? (
                    <CircleCheck className='mt-0.5 size-4 shrink-0 text-emerald-500' />
                  ) : (
                    <CircleAlert className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
                  )}
                  <div className='min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='truncate font-medium'>
                        {p.displayName}
                      </span>
                      <Badge
                        variant='outline'
                        className='rounded-full px-1.5 py-0 text-[10px] font-normal'
                      >
                        {p.protocolLabel}
                      </Badge>
                      <Badge
                        variant='outline'
                        className={cn(
                          'rounded-full px-1.5 py-0 text-[10px] font-normal',
                          p.configured
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'text-muted-foreground'
                        )}
                      >
                        {p.configured ? '已配置' : '未配置'}
                      </Badge>
                      <Badge
                        variant='outline'
                        className={cn(
                          'rounded-full px-1.5 py-0 text-[10px] font-normal',
                          p.status === '0'
                            ? 'border-border text-muted-foreground'
                            : 'border-zinc-400/40 bg-zinc-500/10 text-muted-foreground'
                        )}
                      >
                        {p.status === '0' ? '启用' : '停用'}
                      </Badge>
                    </div>
                    <p className='mt-1 truncate font-mono text-[11px] text-muted-foreground'>
                      {p.code} · {p.baseUrl || '(未配置 base URL)'}
                    </p>
                    <p className='truncate font-mono text-[11px] text-muted-foreground'>
                      密钥: {p.credentialKey || '-'}
                    </p>
                    {!p.configured && (
                      <p className='mt-1 text-[11px] leading-4 text-muted-foreground'>
                        请补齐 base URL 并在 Nacos personal-work.yml 配置对应密钥属性
                      </p>
                    )}
                  </div>
                  <div className='flex shrink-0 items-center gap-0.5'>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          className='size-7 text-muted-foreground'
                          disabled={
                            providerStatusMutation.isPending &&
                            providerStatusMutation.variables?.id === p.id
                          }
                          onClick={() =>
                            providerStatusMutation.mutate({
                              id: p.id,
                              status: p.status === '0' ? '1' : '0',
                            })
                          }
                        >
                          <span className='text-center text-[10px]'>
                            {p.status === '0' ? '停' : '启'}
                          </span>
                          <span className='sr-only'>
                            {p.status === '0' ? '停用' : '启用'}
                          </span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {p.status === '0' ? '停用供应商' : '启用供应商'}
                      </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          className='size-7 text-muted-foreground'
                          onClick={() => openEditProvider(p)}
                        >
                          <Pencil className='size-3.5' />
                          <span className='sr-only'>编辑供应商</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>编辑供应商</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          className='size-7 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                          onClick={() => setDeleteProvider(p)}
                        >
                          <Trash2 className='size-3.5' />
                          <span className='sr-only'>删除供应商</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>删除供应商</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
                <p className='mt-2 text-[11px] text-muted-foreground'>
                  {p.modelCount} 个模型
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 模型库 */}
      <div className='space-y-3'>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='me-auto'>
            <h2 className='text-sm font-medium'>模型库</h2>
            <p className='text-xs text-muted-foreground'>
              按类型区分能力参数;停用或被功能绑定的模型有使用保护
            </p>
          </div>
          <Input
            placeholder='展示名称或模型 ID'
            className='w-56'
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              setKeyword(keywordInput.trim())
              setPagination((p) => ({ ...p, pageNum: 1 }))
            }}
          />
          <Select
            value={typeFilter}
            onValueChange={(v) => {
              setTypeFilter(v)
              setPagination((p) => ({ ...p, pageNum: 1 }))
            }}
          >
            <SelectTrigger className='w-28'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部类型</SelectItem>
              {(metaQuery.data?.types ?? []).map((t) => (
                <SelectItem key={t.code} value={t.code}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={providerFilter}
            onValueChange={(v) => {
              setProviderFilter(v)
              setPagination((p) => ({ ...p, pageNum: 1 }))
            }}
          >
            <SelectTrigger className='w-36'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部供应商</SelectItem>
              {providers.map((p) => (
                <SelectItem key={p.code} value={p.code}>
                  {p.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant='outline'
            size='icon'
            disabled={modelsQuery.isFetching}
            onClick={() => void modelsQuery.refetch()}
            aria-label='刷新模型'
          >
            <RotateCcw
              className={cn(modelsQuery.isFetching && 'animate-spin')}
            />
          </Button>
          <Button variant='outline' onClick={resetFilters}>
            重置
          </Button>
        </div>

        <div className='rounded-xl border border-border bg-card'>
          <div className='grid grid-cols-[minmax(200px,1.5fr)_70px_minmax(120px,1fr)_minmax(190px,1.4fr)_130px_100px] items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-medium text-muted-foreground'>
            <span>模型</span>
            <span>类型</span>
            <span>供应商</span>
            <span>能力参数</span>
            <span>状态</span>
            <span className='text-right'>操作</span>
          </div>
          {modelsQuery.isLoading ? (
            <div className='flex h-32 items-center justify-center text-sm text-muted-foreground'>
              加载中…
            </div>
          ) : rows.length === 0 ? (
            <div className='flex h-32 items-center justify-center text-sm text-muted-foreground'>
              没有符合条件的模型,点击右上角「新增模型」
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className='grid grid-cols-[minmax(200px,1.5fr)_70px_minmax(120px,1fr)_minmax(190px,1.4fr)_130px_100px] items-center gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0'
              >
                <div className='min-w-0'>
                  <button
                    type='button'
                    className='block max-w-full truncate text-left font-medium hover:underline'
                    onClick={() => openEditModel(row.id)}
                  >
                    {row.displayName}
                  </button>
                  <p className='truncate font-mono text-[11px] text-muted-foreground'>
                    {row.modelKey}
                  </p>
                </div>
                <span className='text-xs text-muted-foreground'>
                  {typeLabel(row.modelType)}
                </span>
                <div className='min-w-0'>
                  <p className='truncate text-xs text-muted-foreground'>
                    {row.providerName}
                  </p>
                  <p className='truncate font-mono text-[10px] text-muted-foreground'>
                    {row.providerCode}
                  </p>
                </div>
                <ModelSpecSummary model={row} />
                <div className='flex flex-col items-start gap-1'>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap',
                      row.status === '0'
                        ? 'border-border text-muted-foreground'
                        : 'border-zinc-400/40 bg-zinc-500/10 text-muted-foreground'
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        row.status === '0' ? 'bg-emerald-500' : 'bg-zinc-400'
                      )}
                    />
                    {row.status === '0' ? '启用' : '停用'}
                  </span>
                  {row.status === '0' && !row.available && (
                    <span className='text-[10px] text-amber-600 dark:text-amber-400'>
                      供应商不可用
                    </span>
                  )}
                </div>
                <div className='flex items-center justify-end gap-1'>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='size-8 text-muted-foreground'
                        disabled={
                          modelStatusMutation.isPending &&
                          modelStatusMutation.variables?.id === row.id
                        }
                        onClick={() =>
                          modelStatusMutation.mutate({
                            id: row.id,
                            status: row.status === '0' ? '1' : '0',
                          })
                        }
                      >
                        <span className='size-4 text-center text-[10px] leading-4'>
                          {row.status === '0' ? '停' : '启'}
                        </span>
                        <span className='sr-only'>
                          {row.status === '0' ? '停用' : '启用'}
                        </span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {row.status === '0' ? '停用模型' : '启用模型'}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='size-8 text-muted-foreground'
                        onClick={() => openEditModel(row.id)}
                      >
                        <Pencil className='size-4' />
                        <span className='sr-only'>编辑</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>编辑</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                        onClick={() => setDeleteModel(row)}
                      >
                        <Trash2 className='size-4' />
                        <span className='sr-only'>删除</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>删除</TooltipContent>
                  </Tooltip>
                </div>
              </div>
            ))
          )}
        </div>

        <ServerPagination
          total={total}
          pageNum={pagination.pageNum}
          pageSize={pagination.pageSize}
          disabled={modelsQuery.isFetching}
          onPageChange={(pageNum) => setPagination((p) => ({ ...p, pageNum }))}
          onPageSizeChange={(pageSize) =>
            setPagination({ pageNum: 1, pageSize })
          }
        />
      </div>

      <ProviderDialog
        key={`provider-${editProvider?.id ?? 'new'}-${providerDialogOpen ? 'open' : 'closed'}`}
        open={providerDialogOpen}
        onOpenChange={setProviderDialogOpen}
        provider={editProvider}
        meta={metaQuery.data}
      />

      <ModelDialog
        key={`model-${editModelId ?? 'new'}-${modelDialogOpen ? 'open' : 'closed'}`}
        open={modelDialogOpen}
        onOpenChange={setModelDialogOpen}
        modelId={editModelId}
        providers={providers}
        meta={metaQuery.data}
      />

      <ModelWatchDialog
        open={watchDialogOpen}
        onOpenChange={handleWatchOpenChange}
        providers={providers}
      />

      <ConfirmDialog
        open={deleteProvider !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteProvider(null)
        }}
        title='删除供应商'
        desc={`确定删除「${deleteProvider?.displayName ?? ''}」吗?供应商下仍有模型时不可删除。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteProviderMutation.isPending}
        handleConfirm={() => {
          if (deleteProvider) deleteProviderMutation.mutate(deleteProvider.id)
        }}
      />

      <ConfirmDialog
        open={deleteModel !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteModel(null)
        }}
        title='删除模型'
        desc={`确定删除「${deleteModel?.displayName ?? ''}」吗?正被功能使用的模型不可删除。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteModelMutation.isPending}
        handleConfirm={() => {
          if (deleteModel) deleteModelMutation.mutate(deleteModel.id)
        }}
      />
    </PageShell>
  )
}

function ModelSpecSummary({ model }: { model: AiModel }) {
  const spec = model.spec ?? {}
  if (model.modelType === 'chat') {
    const parts = [
      `默认思考 ${reasoningEffortShortLabel(spec.reasoningEffort)}`,
      spec.maxTokens != null ? `上限 ${spec.maxTokens} token` : null,
    ].filter(Boolean)
    return (
      <span className='truncate text-xs text-muted-foreground'>
        {parts.length > 0 ? parts.join(' · ') : '使用模型默认参数'}
      </span>
    )
  }
  const sizes = splitSizes(spec.sizes)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className='cursor-default truncate text-xs text-muted-foreground'>
          默认 {spec.defaultSize ?? '-'} · ≤{spec.maxCount ?? 1} 张
          {spec.supportReference === '1' ? ' · 可参考图' : ''}
        </span>
      </TooltipTrigger>
      <TooltipContent side='bottom' className='max-w-72 break-words'>
        全部尺寸: {sizes.join('、') || '-'}
      </TooltipContent>
    </Tooltip>
  )
}
