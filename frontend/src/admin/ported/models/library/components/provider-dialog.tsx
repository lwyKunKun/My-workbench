import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  addAiProvider,
  updateAiProvider,
  type AiMeta,
  type AiProvider,
} from '@/admin/pw-api/ai-models'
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

interface ProviderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: AiProvider | null
  meta: AiMeta | undefined
}

const schema = z.object({
  code: z
    .string()
    .min(1, '请输入供应商标识')
    .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, '仅支持小写字母/数字/中划线'),
  displayName: z.string().min(1, '请输入供应商名称').max(64, '名称过长'),
  protocol: z.string().min(1, '请选择协议'),
  baseUrl: z
    .string()
    .max(512, 'base URL 过长')
    .refine(
      (v) =>
        !v || v.startsWith('http://') || v.startsWith('https://'),
      'base URL 格式不正确'
    ),
  credentialKey: z.string().max(128, '密钥引用路径过长'),
  status: z.boolean(),
  sortOrder: z.number().int('排序须为整数').min(0),
  remark: z.string().max(500, '备注过长'),
})

type FormValues = z.infer<typeof schema>

function initialValues(provider: AiProvider | null): FormValues {
  return {
    code: provider?.code ?? '',
    displayName: provider?.displayName ?? '',
    protocol: provider?.protocol ?? '',
    baseUrl: provider?.baseUrl ?? '',
    credentialKey: provider?.credentialKey ?? '',
    status: provider ? provider.status === '0' : true,
    sortOrder: provider?.sortOrder ?? 0,
    remark: provider?.remark ?? '',
  }
}

/**
 * 供应商接入配置弹窗:只维护协议/base URL/密钥引用路径,不录入密钥值。
 */
export function ProviderDialog({
  open,
  onOpenChange,
  provider,
  meta,
}: ProviderDialogProps) {
  const isEdit = provider != null
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues(provider),
  })

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        ...(provider ? { id: provider.id } : {}),
        code: values.code.trim(),
        displayName: values.displayName.trim(),
        protocol: values.protocol,
        baseUrl: values.baseUrl.trim(),
        credentialKey: values.credentialKey.trim(),
        status: values.status ? '0' : '1',
        sortOrder: values.sortOrder,
        remark: values.remark.trim(),
      }
      return isEdit ? updateAiProvider(payload) : addAiProvider(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? '供应商已保存' : '供应商已新增')
      void queryClient.invalidateQueries({ queryKey: ['aiProviders'] })
      void queryClient.invalidateQueries({ queryKey: ['aiModels'] })
      void queryClient.invalidateQueries({ queryKey: ['aiFeatures'] })
      void queryClient.invalidateQueries({ queryKey: ['aiRuntimeOptions'] })
      onOpenChange(false)
    },
  })

  const protocols = meta?.protocols ?? []
  const seenProtocols = new Set<string>()
  const protocolOptions = protocols.filter((p) => {
    if (seenProtocols.has(p.code)) return false
    seenProtocols.add(p.code)
    return true
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !saveMutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[620px]'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑供应商' : '新增供应商'}</DialogTitle>
          <DialogDescription>
            密钥不落库也不在此回填。新供应商请把密钥写入 Nacos
            personal-work.yml,下方填写属性路径即可,修改后热刷新生效。
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
            className='grid gap-4'
          >
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='code'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>供应商标识</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='如 deepseek、dashscope'
                        disabled={isEdit}
                        {...field}
                      />
                    </FormControl>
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
                      <Input placeholder='如 DeepSeek' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name='protocol'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>接入协议</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isEdit}
                  >
                    <FormControl>
                      <SelectTrigger className='w-full'>
                        <SelectValue placeholder='选择协议' />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {protocolOptions.map((p) => (
                        <SelectItem key={p.code} value={p.code}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    协议决定可承载的模型类型及运行时适配器,创建后不可修改
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='baseUrl'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>base URL</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='对话: https://api.deepseek.com/v1;绘画: https://open.bigmodel.cn/api/paas/v4'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    对话协议需包含版本段(如 /v1);迁移供应商留空时兼容读取原
                    Nacos 地址
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='credentialKey'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nacos 密钥路径</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={`pw.ai.providers.${form.watch('code') || '<code>'}.api-key`}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    留空默认使用 pw.ai.providers.&lt;code&gt;.api-key;迁移供应商沿用
                    spring.ai.openai.api-key 或 pw.imagegen.providers 路径
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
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
                  <FormItem>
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
      </DialogContent>
    </Dialog>
  )
}
