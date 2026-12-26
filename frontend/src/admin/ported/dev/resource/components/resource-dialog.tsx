import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  addDevResource,
  getDevResource,
  updateDevResource,
} from '@/admin/pw-api/dev-resource'
import { listEnabledDictData } from '@/admin/pw-api/dict'
import type { DevResource } from '@/admin/pw-api/types'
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import {
  RadioGroup,
  RadioGroupItem,
} from '@/admin/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Textarea } from '@/admin/components/ui/textarea'

interface ResourceDialogProps {
  open: boolean
  /** 编辑时传资源 ID(回显详情),新增传 null */
  resourceId: number | null
  onOpenChange: (open: boolean) => void
}

/** 类型字典标识(与列表页共用) */
const DICT_TYPE = 'ai_tool'

const schema = z.object({
  name: z.string().min(1, '请输入资源名称').max(128, '资源名称过长'),
  resourceType: z.string().min(1, '请选择资源类型'),
  address: z.string().min(1, '请输入资源地址').max(1024, '资源地址过长'),
  intro: z.string().optional(),
  status: z.enum(['0', '1']),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
})

/**
 * 新增/修改工具收藏:类型下拉取字典 ai_tool
 */
export function ResourceDialog({
  open,
  resourceId,
  onOpenChange,
}: ResourceDialogProps) {
  const isEdit = resourceId != null
  const queryClient = useQueryClient()

  // 编辑时拉取详情回显
  const { data: detail } = useQuery({
    queryKey: ['devResource', resourceId],
    queryFn: () => getDevResource(resourceId!),
    enabled: open && isEdit,
  })

  // 类型字典(与列表页共用缓存)
  const { data: dictData } = useQuery({
    queryKey: ['dictData', DICT_TYPE],
    queryFn: () => listEnabledDictData(DICT_TYPE),
    staleTime: 60 * 1000,
  })
  const typeList = dictData ?? []

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      resourceType: '',
      address: '',
      intro: '',
      status: '0',
      sort: 0,
    },
  })

  // 打开时以 detail/默认值重置表单；详情迟到且用户未输入时补填，已输入不覆盖
  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detail) return
    if (!justOpened && form.formState.isDirty) return
    const source = isEdit ? detail : undefined
    form.reset({
      name: source?.name ?? '',
      resourceType: source?.resourceType ?? '',
      address: source?.address ?? '',
      intro: source?.intro ?? '',
      status: (source?.status ?? '0') as '0' | '1',
      sort: source?.sort ?? 0,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detail])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: DevResource = {
        ...values,
        intro: values.intro ?? '',
        sort: values.sort ?? 0,
      }
      return isEdit
        ? updateDevResource({ id: resourceId!, ...payload })
        : addDevResource(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devResources'] })
      queryClient.invalidateQueries({ queryKey: ['devResource'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改资源' : '新增资源'}</DialogTitle>
          <DialogDescription>
            记录收集的 Skill、Plugin、MCP 服务器等 AI 工具资源
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='name'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>名称</FormLabel>
                    <FormControl>
                      <Input placeholder='请输入资源名称' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='resourceType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>类型</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder='选择类型' />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {typeList.map((d) => (
                          <SelectItem key={d.id} value={d.dictValue ?? ''}>
                            {d.dictLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name='address'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>地址</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='仓库/链接/命令均可,如 https://...'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='intro'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>介绍</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={6}
                      placeholder='资源用途与特点说明(可选,支持 Markdown 格式,详情页按 Markdown 渲染)'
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
                name='status'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>状态</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='0' id='resource-status-0' />
                        <label
                          htmlFor='resource-status-0'
                          className='cursor-pointer text-sm'
                        >
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='resource-status-1' />
                        <label
                          htmlFor='resource-status-1'
                          className='cursor-pointer text-sm'
                        >
                          过时
                        </label>
                      </div>
                    </RadioGroup>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='sort'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>排序</FormLabel>
                    <FormControl>
                      <Input
                        type='number'
                        min={0}
                        value={field.value}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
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
                disabled={mutation.isPending}
              >
                取消
              </Button>
              <Button type='submit' disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className='animate-spin' />}
                确定
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
