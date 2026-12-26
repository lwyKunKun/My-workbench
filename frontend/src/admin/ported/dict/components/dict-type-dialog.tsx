import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addDictType, updateDictType } from '@/admin/pw-api/dict'
import type { SysDictType } from '@/admin/pw-api/types'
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

interface DictTypeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  dictType: SysDictType | null
}

const schema = z.object({
  dictName: z.string().min(1, '请输入字典名称').max(64, '名称过长'),
  dictType: z
    .string()
    .min(1, '请输入字典类型')
    .max(64, '类型过长')
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, '仅支持字母、数字、下划线,以字母开头'),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
  status: z.enum(['0', '1']),
  remark: z.string().max(500, '备注过长').optional(),
})

/**
 * 新增/修改字典类型(修改 dict_type 会级联同步其下字典数据)
 */
export function DictTypeDialog({
  open,
  onOpenChange,
  dictType,
}: DictTypeDialogProps) {
  const isEdit = !!dictType
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      dictName: '',
      dictType: '',
      sort: 0,
      status: '0',
      remark: '',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      dictName: dictType?.dictName ?? '',
      dictType: dictType?.dictType ?? '',
      sort: dictType?.sort ?? 0,
      status: (dictType?.status ?? '0') as '0' | '1',
      remark: dictType?.remark ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dictType])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: SysDictType = { ...values, sort: values.sort ?? 0 }
      return isEdit
        ? updateDictType({ id: dictType!.id, ...payload })
        : addDictType(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dictTypes'] })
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
          <DialogTitle>{isEdit ? '修改字典类型' : '新增字典类型'}</DialogTitle>
          <DialogDescription>
            字典类型全局唯一;修改类型标识会同步更新其下所有字典数据
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='dictName'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>字典名称</FormLabel>
                  <FormControl>
                    <Input placeholder='如:用户性别' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='dictType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>字典类型</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='如:sys_user_sex'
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
                      <RadioGroupItem value='0' id='dict-type-status-0' />
                      <label
                        htmlFor='dict-type-status-0'
                        className='cursor-pointer text-sm'
                      >
                        正常
                      </label>
                    </div>
                    <div className='flex items-center gap-1.5'>
                      <RadioGroupItem value='1' id='dict-type-status-1' />
                      <label
                        htmlFor='dict-type-status-1'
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
