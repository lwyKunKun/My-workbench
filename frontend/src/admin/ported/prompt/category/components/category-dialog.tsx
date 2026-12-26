import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addPromptCategory, updatePromptCategory } from '@/admin/pw-api/prompt'
import type { PromptCategory } from '@/admin/pw-api/types'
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

interface CategoryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  category: PromptCategory | null
}

const schema = z.object({
  name: z.string().min(1, '请输入分类名称').max(64, '名称过长'),
  icon: z.string().max(128, '图标名过长').optional(),
  description: z.string().max(255, '描述过长').optional(),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
  status: z.enum(['0', '1']),
})

/**
 * 新增/修改提示词分类
 */
export function CategoryDialog({
  open,
  onOpenChange,
  category,
}: CategoryDialogProps) {
  const isEdit = !!category
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      icon: '',
      description: '',
      sort: 0,
      status: '0',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      name: category?.name ?? '',
      icon: category?.icon ?? '',
      description: category?.description ?? '',
      sort: category?.sort ?? 0,
      status: (category?.status ?? '0') as '0' | '1',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: PromptCategory = { ...values, sort: values.sort ?? 0 }
      return isEdit
        ? updatePromptCategory({ id: category!.id, ...payload })
        : addPromptCategory(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promptCategories'] })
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
          <DialogTitle>{isEdit ? '修改分类' : '新增分类'}</DialogTitle>
          <DialogDescription>
            分类为扁平结构,顺序由排序值控制(越小越靠前)
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>分类名称</FormLabel>
                  <FormControl>
                    <Input placeholder='请输入分类名称' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='icon'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>图标(可选)</FormLabel>
                    <FormControl>
                      <Input placeholder='图标名,如 folder' {...field} />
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
                      <RadioGroupItem value='0' id='category-status-0' />
                      <label
                        htmlFor='category-status-0'
                        className='cursor-pointer text-sm'
                      >
                        正常
                      </label>
                    </div>
                    <div className='flex items-center gap-1.5'>
                      <RadioGroupItem value='1' id='category-status-1' />
                      <label
                        htmlFor='category-status-1'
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
              name='description'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>描述</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder='分类描述(可选)'
                      {...field}
                    />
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
