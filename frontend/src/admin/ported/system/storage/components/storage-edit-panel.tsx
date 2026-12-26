import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Beaker, FlaskConical, Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import {
  addStorage,
  testStorage,
  testStorageConfig,
  updateStorage,
} from '@/admin/pw-api/storage'
import type { StorageConfig } from '@/admin/pw-api/types'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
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
import { Switch } from '@/admin/components/ui/switch'
import { Textarea } from '@/admin/components/ui/textarea'

interface StorageEditPanelProps {
  /** null = 新建 */
  storage: StorageConfig | null
  /** 保存成功后回调,携带存储名称(新建后用于选中列表中的新条目) */
  onSaved: (storageName: string) => void
}

const schema = z.object({
  storageName: z
    .string()
    .min(1, '请输入存储名称')
    .max(64, '名称过长')
    .regex(
      /^[a-z0-9][a-z0-9_-]{0,63}$/,
      '仅支持小写字母、数字、中划线或下划线'
    ),
  endpoint: z
    .string()
    .min(1, '请输入 Endpoint')
    .regex(/^https?:\/\/\S+$/i, '须以 http:// 或 https:// 开头'),
  region: z.string().min(1, '请输入区域').max(64, '区域过长'),
  bucketName: z.string().min(1, '请输入存储桶名').max(100, '桶名过长'),
  publicRead: z.boolean(),
  presignExpireMinutes: z
    .number()
    .int('须为整数')
    .min(1, '至少 1 分钟')
    .max(43200, '最多 30 天'),
  pathStyle: z.boolean(),
  publicBaseUrl: z
    .string()
    .max(255, '地址过长')
    .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), '须以 http:// 或 https:// 开头'),
  objectPrefix: z.string().max(128, '前缀过长'),
  accessKey: z.string().max(255, 'AK 过长'),
  secretKey: z.string().max(255, 'SK 过长'),
  remark: z.string().max(500, '备注过长'),
})

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = {
  storageName: '',
  endpoint: '',
  region: 'us-east-1',
  bucketName: '',
  publicRead: true,
  presignExpireMinutes: 120,
  pathStyle: false,
  publicBaseUrl: '',
  objectPrefix: '',
  accessKey: '',
  secretKey: '',
  remark: '',
}

/**
 * 右侧编辑卡片:新新增/编辑存储条目;AK/SK 不入库,按存储名称去 Nacos 的 pw.oss.secrets.<name> 读取
 */
export function StorageEditPanel({ storage, onSaved }: StorageEditPanelProps) {
  const isEdit = !!storage?.storageId
  const queryClient = useQueryClient()

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  })

  useEffect(() => {
    if (storage) {
      form.reset({
        storageName: storage.storageName ?? '',
        endpoint: storage.endpoint ?? '',
        region: storage.region || 'us-east-1',
        bucketName: storage.bucketName ?? '',
        publicRead: storage.publicRead ?? true,
        presignExpireMinutes: storage.presignExpireMinutes || 120,
        pathStyle: storage.pathStyle ?? false,
        publicBaseUrl: storage.publicBaseUrl ?? '',
        objectPrefix: storage.objectPrefix ?? '',
        accessKey: storage.accessKey ?? '',
        secretKey: '',
        remark: storage.remark ?? '',
      })
    } else {
      form.reset(EMPTY)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage])

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: StorageConfig = {
        ...values,
        storageId: storage?.storageId,
        publicBaseUrl: values.publicBaseUrl || '',
        objectPrefix: values.objectPrefix || '',
        accessKey: values.accessKey || '',
        // 编辑时留空表示沿用已存密钥
        secretKey: values.secretKey || '',
        remark: values.remark || '',
      }
      return isEdit ? updateStorage(payload) : addStorage(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? '存储配置已保存' : '存储配置已新增')
      queryClient.invalidateQueries({ queryKey: ['storages'] })
      queryClient.invalidateQueries({ queryKey: ['storage-active'] })
      onSaved(form.getValues('storageName'))
    },
  })

  const testMutation = useMutation({
    mutationFn: (storageId: number) => testStorage(storageId),
    onSuccess: (result) => {
      if (result.success) {
        toast.success(`连接正常(${result.latencyMs} ms)`)
      } else {
        toast.error(result.message || '连通测试失败')
      }
    },
  })

  const testUnsavedMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: StorageConfig = {
        ...values,
        storageId: storage?.storageId,
        publicBaseUrl: values.publicBaseUrl || '',
        objectPrefix: values.objectPrefix || '',
        accessKey: values.accessKey || '',
        secretKey: values.secretKey || '',
        remark: values.remark || '',
      }
      return testStorageConfig(payload)
    },
    onSuccess: (result) => {
      if (result.success) {
        toast.success(`连接正常(${result.latencyMs ?? 0} ms,未保存配置)`)
      } else {
        toast.error(result.message || '连通测试失败')
      }
    },
  })

  const hasSecret = !!storage?.hasSecret

  return (
    <Card>
      <CardHeader className='border-b'>
        <CardTitle className='flex items-center gap-2'>
          {isEdit ? `编辑存储:${storage?.storageName}` : '新增存储'}
          {storage?.active && <Badge>启用中</Badge>}
        </CardTitle>
        <CardDescription>
          连接信息与密钥均存数据库;密钥保存后不再回显
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='storageName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>存储名称</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='如 rustfs / aliyun'
                        disabled={isEdit}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      创建后不可修改,也是 Nacos 密钥的键
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='region'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>区域</FormLabel>
                    <FormControl>
                      <Input placeholder='us-east-1' {...field} />
                    </FormControl>
                    <FormDescription>S3 协议必填,不确定填 us-east-1</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name='endpoint'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Endpoint</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='https://oss-cn-hangzhou.aliyuncs.com 或 http://192.168.1.10:9000'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='bucketName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>存储桶</FormLabel>
                    <FormControl>
                      <Input placeholder='存储桶名称(需已存在)' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='objectPrefix'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>对象键前缀</FormLabel>
                    <FormControl>
                      <Input placeholder='可空,如 personal-work' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name='publicBaseUrl'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>公共访问前缀</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='可空;反代/CDN 场景填 https://cdn.example.com'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    非空时公共读 URL 直接拼 “前缀/对象键”,不再按端点推导
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='publicRead'
                render={({ field }) => (
                  <FormItem className='flex flex-row items-center justify-between rounded-lg border p-3'>
                    <div className='space-y-0.5'>
                      <FormLabel>桶公共读</FormLabel>
                      <FormDescription>关闭后上传返回预签名 URL</FormDescription>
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
              <FormField
                control={form.control}
                name='pathStyle'
                render={({ field }) => (
                  <FormItem className='flex flex-row items-center justify-between rounded-lg border p-3'>
                    <div className='space-y-0.5'>
                      <FormLabel>Path-Style 访问</FormLabel>
                      <FormDescription>MinIO / RustFS 通常需要开启</FormDescription>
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

            <FormField
              control={form.control}
              name='presignExpireMinutes'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>预签名有效期(分钟)</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min={1}
                      max={43200}
                      value={field.value}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === '' ? 0 : Number(e.target.value)
                        )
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
                    <Textarea rows={2} placeholder='可空' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='accessKey'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Access Key</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='如 minioadmin'
                        autoComplete='off'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='secretKey'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Secret Key</FormLabel>
                    <FormControl>
                      <Input
                        type='password'
                        autoComplete='new-password'
                        placeholder={
                          isEdit && hasSecret ? '已保存,留空则不修改' : '请输入 Secret Key'
                        }
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className='flex gap-2'>
              {isEdit && storage?.storageId && (
                <Button
                  type='button'
                  variant='outline'
                  disabled={testMutation.isPending}
                  onClick={() => testMutation.mutate(storage.storageId!)}
                >
                  <FlaskConical />
                  {testMutation.isPending ? '测试中...' : '测试连接'}
                </Button>
              )}
              <Button
                type='button'
                variant='outline'
                disabled={testUnsavedMutation.isPending}
                onClick={() => void form.handleSubmit((v) => testUnsavedMutation.mutate(v))()}
              >
                <Beaker />
                {testUnsavedMutation.isPending ? '测试中...' : '测试当前配置'}
              </Button>
              <Button type='submit' disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <Save />
                )}
                保存
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
