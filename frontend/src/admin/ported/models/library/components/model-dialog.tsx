import { useEffect, useMemo, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  addAiModel,
  getAiModel,
  REASONING_EFFORT_OPTIONS,
  updateAiModel,
  type AiMeta,
  type AiModel,
  type AiModelSpec,
  type AiModelType,
  type AiProvider,
} from '@/admin/pw-api/ai-models'
import { EffortSlider } from './effort-slider'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Switch } from '@/admin/components/ui/switch'
import { splitSizes } from '@/admin/ported/models/library/spec-utils'

interface ModelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  modelId: number | null
  providers: AiProvider[]
  meta: AiMeta | undefined
}

const schema = z
  .object({
    modelType: z.enum(['chat', 'image', 'rerank']),
    providerCode: z.string().min(1, '请选择供应商'),
    modelKey: z.string().min(1, '请输入厂商模型 ID').max(128, '模型 ID 过长'),
    displayName: z.string().min(1, '请输入展示名称').max(64, '展示名称过长'),
    reasoningEffort: z.enum(['default', 'low', 'medium', 'high', 'xhigh', 'max']),
    maxTokens: z
      .number()
      .int('须为整数')
      .min(1, '至少为 1')
      .max(200000, '不能超过 200000')
      .optional(),
    supportsToolCalling: z.boolean(),
    sizes: z.string().optional(),
    defaultSize: z.string().optional(),
    maxCount: z
      .number()
      .int('张数须为整数')
      .min(1, '至少 1 张')
      .max(10, '最多 10 张'),
    supportReference: z.boolean(),
    status: z.boolean(),
    sortOrder: z.number().int('排序须为整数').min(0),
    remark: z.string().max(500, '备注过长'),
  })
  .superRefine((values, ctx) => {
    if (values.modelType !== 'image') return
    const sizes = splitSizes(values.sizes)
    if (sizes.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sizes'],
        message: '至少配置一个尺寸,逗号分隔',
      })
      return
    }
    if (!values.defaultSize || !sizes.includes(values.defaultSize)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultSize'],
        message: '默认尺寸须来自尺寸白名单',
      })
    }
  })

type FormValues = z.infer<typeof schema>

const IMAGE_DEFAULT_SIZES = '1024x1024,864x1152,1152x864,1344x768,768x1344'

const emptyValues: FormValues = {
  modelType: 'chat',
  providerCode: '',
  modelKey: '',
  displayName: '',
  reasoningEffort: 'default',
  maxTokens: undefined,
  sizes: '',
  defaultSize: '',
  maxCount: 1,
  supportReference: false,
  supportsToolCalling: false,
  status: true,
  sortOrder: 0,
  remark: '',
}

function toFormValues(model: AiModel): FormValues {
  const spec = model.spec ?? {}
  const effort = spec.reasoningEffort ?? 'default'
  return {
    modelType: model.modelType,
    providerCode: model.providerCode ?? '',
    modelKey: model.modelKey ?? '',
    displayName: model.displayName ?? '',
    reasoningEffort: REASONING_EFFORT_OPTIONS.some((o) => o.value === effort)
      ? (effort as FormValues['reasoningEffort'])
      : 'default',
    maxTokens: spec.maxTokens ?? undefined,
    sizes: spec.sizes ?? '',
    defaultSize: spec.defaultSize ?? '',
    maxCount: spec.maxCount ?? 1,
    supportReference: spec.supportReference === '1',
    supportsToolCalling: model.supportsToolCalling === true,
    status: model.status === '0',
    sortOrder: model.sortOrder ?? 0,
    remark: model.remark ?? '',
  }
}

/**
 * 模型库编辑弹窗:类型决定 spec 字段;供应商按协议能力过滤。
 */
export function ModelDialog({
  open,
  onOpenChange,
  modelId,
  providers,
  meta,
}: ModelDialogProps) {
  const isEdit = modelId != null
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  })

  const detailQuery = useQuery({
    queryKey: ['aiModel', modelId],
    queryFn: () => getAiModel(modelId as number),
    enabled: open && modelId != null,
  })

  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detailQuery.data) return
    if (!justOpened && form.formState.isDirty) return
    const model = detailQuery.data ?? null
    form.reset(model ? toFormValues(model) : { ...emptyValues })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detailQuery.data])

  const modelType = form.watch('modelType')
  const providerCode = form.watch('providerCode')
  const sizesInput = form.watch('sizes')
  const sizeOptions = useMemo(() => splitSizes(sizesInput), [sizesInput])
  const compatibleProviders = providers.filter((p) => p.modelType === modelType)
  const typeLabel = (type: string) =>
    meta?.types.find((t) => t.code === type)?.label ?? type

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const spec: AiModelSpec =
        values.modelType === 'chat'
          ? isEdit
            ? {
                reasoningEffort:
                  values.reasoningEffort === 'default'
                    ? null
                    : values.reasoningEffort,
                maxTokens: values.maxTokens ?? null,
                // 温度字段已下线（思考模型温度由档位决定），顺手清理历史残留键
                temperature: null,
              }
            : {
                ...(values.reasoningEffort !== 'default'
                  ? { reasoningEffort: values.reasoningEffort }
                  : {}),
                ...(values.maxTokens != null
                  ? { maxTokens: values.maxTokens }
                  : {}),
              }
          : values.modelType === 'rerank'
            ? {}
            : {
                sizes: splitSizes(values.sizes).join(','),
                defaultSize: values.defaultSize,
                maxCount: values.maxCount,
                supportReference: values.supportReference ? '1' : '0',
              }
      const payload = {
        ...(modelId != null ? { id: modelId } : {}),
        modelType: values.modelType,
        providerCode: values.providerCode,
        modelKey: values.modelKey.trim(),
        displayName: values.displayName.trim(),
        spec,
        ...(values.modelType === 'chat'
          ? { supportsToolCalling: values.supportsToolCalling }
          : {}),
        status: values.status ? '0' : '1',
        sortOrder: values.sortOrder,
        remark: values.remark.trim(),
      }
      return isEdit ? updateAiModel(payload) : addAiModel(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? '模型已保存' : '模型已新增')
      void queryClient.invalidateQueries({ queryKey: ['aiProviders'] })
      void queryClient.invalidateQueries({ queryKey: ['aiModels'] })
      void queryClient.invalidateQueries({ queryKey: ['aiModel'] })
      void queryClient.invalidateQueries({ queryKey: ['aiFeatures'] })
      void queryClient.invalidateQueries({ queryKey: ['aiRuntimeOptions'] })
      onOpenChange(false)
    },
  })

  const handleTypeChange = (next: AiModelType) => {
    form.setValue('modelType', next)
    const compatible = providers.filter((p) => p.modelType === next)
    if (!compatible.some((p) => p.code === providerCode)) {
      form.setValue('providerCode', '')
    }
    if (next === 'image' && !form.getValues('sizes')) {
      form.setValue('sizes', IMAGE_DEFAULT_SIZES)
      form.setValue('defaultSize', '1024x1024')
      form.setValue('maxCount', 1)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !saveMutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[680px]'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑模型' : '新增模型'}</DialogTitle>
          <DialogDescription>
            模型独立于功能维护;默认给哪个功能使用,请到「功能模型」里绑定。同一供应商同类型下模型
            ID 不可重复。
          </DialogDescription>
        </DialogHeader>

        {isEdit && detailQuery.isError ? (
          <div className='flex h-32 flex-col items-center justify-center gap-2'>
            <p className='text-sm text-muted-foreground'>模型详情加载失败</p>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => void detailQuery.refetch()}
            >
              重试
            </Button>
          </div>
        ) : isEdit && detailQuery.isLoading ? (
          <div className='flex h-32 items-center justify-center'>
            <Loader2 className='size-5 animate-spin text-muted-foreground' />
          </div>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
              className='grid gap-4'
            >
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
                <FormField
                  control={form.control}
                  name='modelType'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>模型类型</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) =>
                          handleTypeChange(v as AiModelType)
                        }
                        disabled={isEdit}
                      >
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue placeholder='选择类型' />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {(meta?.types ?? []).map((t) => (
                            <SelectItem key={t.code} value={t.code}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='providerCode'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>供应商</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isEdit || compatibleProviders.length === 0}
                      >
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue
                              placeholder={
                                compatibleProviders.length === 0
                                  ? `暂无${typeLabel(modelType)}协议供应商`
                                  : '选择供应商'
                              }
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {compatibleProviders.map((p) => (
                            <SelectItem key={p.code} value={p.code}>
                              {p.displayName}
                              {p.configured ? '' : ' · 未配置密钥'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {compatibleProviders.length === 0 && (
                        <FormDescription>
                          请先在右上方「新增供应商」接入对应协议的供应商
                        </FormDescription>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='displayName'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>展示名称</FormLabel>
                      <FormControl>
                        <Input placeholder='下拉框中显示的名称' {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name='modelKey'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>厂商模型 ID</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={
                          modelType === 'chat'
                            ? '如 deepseek-chat、qwen-plus'
                            : modelType === 'rerank'
                              ? '如 gte-rerank'
                              : '如 cogview-4-250304'
                        }
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {modelType === 'rerank' ? (
                <p className='rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground'>
                  重排模型无需能力参数;是否生效由 Nacos pw.ai.rag.rerank.enabled
                  与「功能模型」绑定共同决定。
                </p>
              ) : modelType === 'chat' ? (
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                  <FormField
                    control={form.control}
                    name='reasoningEffort'
                    render={({ field }) => (
                      <FormItem className='sm:col-span-2'>
                        <FormLabel>默认思考力度</FormLabel>
                        <FormControl>
                          <EffortSlider
                            value={field.value}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormDescription>
                          模型级默认档位；若「功能模型」单独指定了档位，优先按功能侧执行
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='maxTokens'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>最大输出 token(可选)</FormLabel>
                        <FormControl>
                          <Input
                            type='number'
                            min={1}
                            placeholder='留空不限，走厂商默认'
                            value={field.value ?? ''}
                            onChange={(e) =>
                              field.onChange(
                                e.target.value === ''
                                  ? undefined
                                  : Number(e.target.value)
                              )
                            }
                          />
                        </FormControl>
                        <FormDescription>
                          思考与正文共用该上限，过低会导致回答被截断
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='supportsToolCalling'
                    render={({ field }) => (
                      <FormItem className='flex flex-row items-center justify-between gap-3 rounded-lg border border-border p-3'>
                        <div className='space-y-0.5'>
                          <FormLabel>支持 Tool Calling</FormLabel>
                          <FormDescription>
                            开启后可挂载联网搜索等工具（需模型支持 tools 协议）
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              ) : (
                <>
                  <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
                    <FormField
                      control={form.control}
                      name='sizes'
                      render={({ field }) => (
                        <FormItem className='sm:col-span-2'>
                          <FormLabel>尺寸白名单</FormLabel>
                          <FormControl>
                            <Input
                              placeholder='1024x1024,16:9,1K,2K,auto(逗号分隔)'
                              {...field}
                            />
                          </FormControl>
                          <FormDescription>
                            支持像素(WxH)、宽高比(X:Y)与档位(1K/2K/4K/auto)
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name='defaultSize'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>默认尺寸</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                            disabled={sizeOptions.length === 0}
                          >
                            <FormControl>
                              <SelectTrigger className='w-full'>
                                <SelectValue placeholder='默认尺寸' />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {sizeOptions.map((s) => (
                                <SelectItem key={s} value={s}>
                                  {s}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
                    <FormField
                      control={form.control}
                      name='maxCount'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>单次最大张数</FormLabel>
                          <FormControl>
                            <Input
                              type='number'
                              min={1}
                              max={10}
                              value={field.value}
                              onChange={(e) =>
                                field.onChange(Number(e.target.value) || 1)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name='supportReference'
                      render={({ field }) => (
                        <FormItem className='flex flex-row items-center justify-between gap-3 rounded-lg border border-border p-3 sm:col-span-2'>
                          <div className='space-y-0.5'>
                            <FormLabel>支持参考图(图生图)</FormLabel>
                            <FormDescription>
                              仅对确有该能力的模型开启
                            </FormDescription>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </>
              )}

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-4'>
                <FormField
                  control={form.control}
                  name='status'
                  render={({ field }) => (
                    <FormItem className='flex flex-row items-center justify-between gap-3 rounded-lg border border-border p-3'>
                      <FormLabel className='shrink-0'>启用</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='sortOrder'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>排序值</FormLabel>
                      <FormControl>
                        <Input
                          type='number'
                          min={0}
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(Number(e.target.value) || 0)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='remark'
                  render={({ field }) => (
                    <FormItem className='sm:col-span-2'>
                      <FormLabel>备注</FormLabel>
                      <FormControl>
                        <Input placeholder='可选' {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className='flex justify-end gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => onOpenChange(false)}
                  disabled={saveMutation.isPending}
                >
                  取消
                </Button>
                <Button type='submit' disabled={saveMutation.isPending}>
                  {saveMutation.isPending && (
                    <Loader2 className='animate-spin' />
                  )}
                  保存
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
