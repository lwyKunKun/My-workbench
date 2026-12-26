import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleHelp } from 'lucide-react'
import { toast } from 'sonner'
import {
  bindAiFeature,
  listAiFeatures,
  listAiModels,
  updateAiFeatureThinking,
  type AiFeature,
  type AiModel,
} from '@/admin/pw-api/ai-models'
import { Badge } from '@/admin/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Switch } from '@/admin/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { PageShell } from '@/admin/components/layout/page-shell'

/**
 * 功能模型:为每个 AI 功能选择默认模型。切换立即保存,下一次调用生效,不要求重启。
 */
export function AiFeatureModels() {
  const queryClient = useQueryClient()
  const featuresQuery = useQuery({
    queryKey: ['aiFeatures'],
    queryFn: listAiFeatures,
  })
  const modelsQuery = useQuery({
    queryKey: ['aiModels', 'all-for-binding'],
    queryFn: () => listAiModels({ pageNum: 1, pageSize: 200 }),
  })

  const bindMutation = useMutation({
    mutationFn: ({
      featureCode,
      modelId,
    }: {
      featureCode: string
      modelId: number
    }) => bindAiFeature(featureCode, modelId),
    onSuccess: (feature) => {
      toast.success(`「${feature.label}」已切换默认模型`)
      void queryClient.invalidateQueries({ queryKey: ['aiFeatures'] })
      void queryClient.invalidateQueries({ queryKey: ['aiRuntimeOptions'] })
    },
  })
  const thinkingMutation = useMutation({
    mutationFn: ({
      featureCode,
      disableThinking,
    }: {
      featureCode: string
      disableThinking: boolean
    }) => updateAiFeatureThinking(featureCode, disableThinking),
    onSuccess: (feature) => {
      toast.success(
        feature.disableThinking
          ? `「${feature.label}」已关闭思考模式`
          : `「${feature.label}」已恢复默认思考模式`
      )
      void queryClient.invalidateQueries({ queryKey: ['aiFeatures'] })
      void queryClient.invalidateQueries({ queryKey: ['aiRuntimeOptions'] })
    },
  })

  const features = featuresQuery.data ?? []
  const allModels = modelsQuery.data?.rows ?? []

  return (
    <PageShell
      title='功能模型'
      description='每个 AI 功能独立选择默认模型;在功能页面临时切换不会改变这里的默认设置'
      contentClassName='max-w-5xl'
    >
      <div className='flex w-full flex-col gap-3'>
        <p className='text-xs leading-5 text-muted-foreground'>
          保存后下一次调用立即使用新模型,进行中的流式回答保持启动时的模型不变。
          「知识库问答」「AI
          绘画」支持在功能页面临时选择其他可用模型;问题改写、闪念合并等后台功能只按此处绑定执行。
        </p>

        {featuresQuery.isLoading ? (
          <div className='flex h-40 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
            加载中…
          </div>
        ) : features.length === 0 ? (
          <div className='flex h-40 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
            暂无可在后台配置的 AI 功能
          </div>
        ) : (
          <div className='divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
            {features.map((feature) => {
              const compatibleModels: AiModel[] = allModels.filter(
                (m) => m.modelType === feature.modelType && m.available
              )
              const pending =
                bindMutation.isPending &&
                bindMutation.variables?.featureCode === feature.code
              const thinkingPending =
                thinkingMutation.isPending &&
                thinkingMutation.variables?.featureCode === feature.code
              return (
                <FeatureRow
                  key={feature.code}
                  feature={feature}
                  compatibleModels={compatibleModels}
                  pending={pending}
                  thinkingPending={thinkingPending}
                  onBind={(modelId) =>
                    bindMutation.mutate({
                      featureCode: feature.code,
                      modelId,
                    })
                  }
                  onToggleThinking={(disableThinking) =>
                    thinkingMutation.mutate({
                      featureCode: feature.code,
                      disableThinking,
                    })
                  }
                />
              )
            })}
          </div>
        )}

        <p className='text-xs leading-5 text-muted-foreground'>
          <span className='font-medium text-foreground'>
            知识库向量模型暂固定
          </span>
          :embedding 模型仍使用现有 Spring AI
          配置,不纳入功能切换,因为已入库切片的向量由固定模型生成,直接更换会导致查询向量与历史向量不在同一空间。
        </p>
      </div>
    </PageShell>
  )
}

function FeatureRow({
  feature,
  compatibleModels,
  pending,
  thinkingPending,
  onBind,
  onToggleThinking,
}: {
  feature: AiFeature
  compatibleModels: AiModel[]
  pending: boolean
  thinkingPending: boolean
  onBind: (modelId: number) => void
  onToggleThinking: (disableThinking: boolean) => void
}) {
  const currentId = feature.modelId != null ? String(feature.modelId) : ''
  const selectDisabled =
    pending || (compatibleModels.length === 0 && feature.modelId == null)

  return (
    <div className='flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:gap-6'>
      <div className='min-w-0 flex-1 space-y-1'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <h2 className='text-sm font-medium'>{feature.label}</h2>
          <Badge
            variant='outline'
            className='rounded-full border-border px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
          >
            {feature.modelTypeLabel}模型
          </Badge>
          <Badge
            variant='outline'
            className='rounded-full border-border px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
          >
            {feature.allowOverride ? '支持页内临时切换' : '仅后台配置'}
          </Badge>
          {feature.available ? (
            <span className='flex items-center gap-1 text-xs text-muted-foreground'>
              <span
                className='size-1.5 rounded-full bg-emerald-500'
                aria-hidden='true'
              />
              已生效
            </span>
          ) : (
            <Badge
              variant='outline'
              className='gap-1 rounded-full border-amber-500/20 bg-amber-500/10 px-1.5 py-0 text-[10px] font-normal text-amber-700 dark:text-amber-400'
            >
              <CircleAlert className='size-3' />
              待配置
            </Badge>
          )}
        </div>
        <p className='text-xs leading-5 text-muted-foreground'>
          {feature.description}
        </p>
        {!feature.available && feature.message && (
          <p className='text-xs leading-5 text-amber-700 dark:text-amber-400'>
            {feature.message}
          </p>
        )}
        {compatibleModels.length === 0 && (
          <p className='text-xs leading-5 text-muted-foreground'>
            暂无可用的{feature.modelTypeLabel}
            模型,请先到「模型与供应商」新增并确认供应商已配置。
          </p>
        )}
      </div>

      <div className='flex w-full shrink-0 flex-col gap-2 md:w-[340px]'>
        <Select
          value={currentId}
          onValueChange={(value) => onBind(Number(value))}
          disabled={selectDisabled}
        >
          <SelectTrigger className='w-full truncate'>
            <SelectValue
              className='min-w-0 truncate'
              placeholder='选择默认模型'
            />
          </SelectTrigger>
          <SelectContent>
            {compatibleModels.map((model) => (
              <SelectItem key={model.id} value={String(model.id)}>
                {model.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {feature.modelType === 'chat' && (
          <div className='flex items-center justify-between gap-2 md:justify-end'>
            <span className='flex items-center gap-1 text-xs text-muted-foreground'>
              关闭思考模式
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type='button'
                    aria-label='关闭思考模式说明'
                    className='inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none'
                  >
                    <CircleHelp className='size-3.5' />
                  </button>
                </TooltipTrigger>
                <TooltipContent side='top' className='max-w-64 text-balance'>
                  开启后请求体将发送 thinking.type =
                  "disabled"，仅对支持该参数的模型（如 deepseek-v4-flash）生效
                </TooltipContent>
              </Tooltip>
            </span>
            <Switch
              checked={feature.disableThinking}
              disabled={thinkingPending || feature.modelId == null}
              onCheckedChange={onToggleThinking}
              aria-label='关闭思考模式'
            />
          </div>
        )}
      </div>
    </div>
  )
}
