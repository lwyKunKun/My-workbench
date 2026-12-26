import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addDictData, updateDictData } from '@/admin/pw-api/dict'
import type { SysDictData } from '@/admin/pw-api/types'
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
import { RadioGroup, RadioGroupItem } from '@/admin/components/ui/radio-group'
import { Textarea } from '@/admin/components/ui/textarea'

interface DictDataDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 所属字典类型标识(来自左侧选中类型) */
  dictType: string
  dictTypeName: string
  data: SysDictData | null
}

const schema = z.object({
  dictLabel: z.string().min(1, '请输入数据标签').max(128, '标签过长'),
  dictValue: z.string().min(1, '请输入数据值').max(128, '数据值过长'),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
  status: z.enum(['0', '1']),
  remark: z.string().max(500, '备注过长').optional(),
})

/**
 * 新增/修改字典数据(同类型内数据值唯一)
 */
export function DictDataDialog({
  open,
  onOpenChange,
  dictType,
  dictTypeName,
  data,
}: DictDataDialogProps) {
  const isEdit = !!data
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      dictLabel: '',
      dictValue: '',
      sort: 0,
      status: '0',
      remark: '',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      dictLabel: data?.dictLabel ?? '',
      dictValue: data?.dictValue ?? '',
      sort: data?.sort ?? 0,
      status: (data?.status ?? '0') as '0' | '1',
      remark: data?.remark ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: SysDictData = {
        ...values,
        dictType,
        sort: values.sort ?? 0,
      }
      return isEdit
        ? updateDictData({ id: data!.id, ...payload })
        : addDictData(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dictData'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改字典数据' : '新增字典数据'}</DialogTitle>
          <DialogDescription>
            所属类型自动取自左侧当前选中的字典类型,同一类型下数据值不可重复
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            {/* 所属类型:自动带入当前选中类型,只读展示 */}
            <FormItem>
              <FormLabel>所属类型</FormLabel>
              <FormControl>
                <Input
                  value={
                    dictTypeName
                      ? `${dictTypeName}(${dictType})`
                      : dictType
                  }
                  disabled
                />
              </FormControl>
            </FormItem>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='dictLabel'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>数据标签</FormLabel>
                    <FormControl>
                      <Input placeholder='如:男' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='dictValue'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>数据值</FormLabel>
                    <FormControl>
                      <Input placeholder='如:0' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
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
                        <RadioGroupItem value='0' id='dict-data-status-0' />
                        <label
                          htmlFor='dict-data-status-0'
                          className='cursor-pointer text-sm'
                        >
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='dict-data-status-1' />
                        <label
                          htmlFor='dict-data-status-1'
                          className='cursor-pointer text-sm'
                        >
                          停用
                        </label>
                      </div>
                    </RadioGroup>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name='remark'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>备注</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder='备注(可选)' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
