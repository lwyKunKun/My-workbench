import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addNotice, updateNotice } from '@/admin/pw-api/notice'
import type { SysNotice } from '@/admin/pw-api/types'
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

interface NoticeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  notice: SysNotice | null
}

const schema = z.object({
  noticeTitle: z.string().min(1, '请输入公告标题').max(100, '标题过长'),
  noticeType: z.enum(['1', '2']),
  status: z.enum(['0', '1']),
  noticeContent: z.string().max(5000, '内容过长').optional(),
})

/**
 * 新增/修改公告:提交成功后后端会自动通过 WebSocket 广播站内信
 */
export function NoticeDialog({ open, onOpenChange, notice }: NoticeDialogProps) {
  const isEdit = !!notice
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { noticeTitle: '', noticeType: '1', status: '0', noticeContent: '' },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      noticeTitle: notice?.noticeTitle ?? '',
      noticeType: (notice?.noticeType ?? '1') as '1' | '2',
      status: (notice?.status ?? '0') as '0' | '1',
      noticeContent: notice?.noticeContent ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, notice])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: SysNotice = { ...values, noticeContent: values.noticeContent || '' }
      return isEdit
        ? updateNotice({ noticeId: notice!.noticeId, ...payload })
        : addNotice(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notices'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改公告' : '新增公告'}</DialogTitle>
          <DialogDescription>
            保存后系统将通过站内信实时推送给在线用户
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='noticeTitle'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>公告标题</FormLabel>
                  <FormControl>
                    <Input placeholder='请输入公告标题' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='noticeType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>公告类型</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='notice-type-1' />
                        <label htmlFor='notice-type-1' className='cursor-pointer text-sm'>
                          通知
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='2' id='notice-type-2' />
                        <label htmlFor='notice-type-2' className='cursor-pointer text-sm'>
                          公告
                        </label>
                      </div>
                    </RadioGroup>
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
                        <RadioGroupItem value='0' id='notice-status-0' />
                        <label htmlFor='notice-status-0' className='cursor-pointer text-sm'>
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='notice-status-1' />
                        <label htmlFor='notice-status-1' className='cursor-pointer text-sm'>
                          关闭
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
              name='noticeContent'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>公告内容</FormLabel>
                  <FormControl>
                    <Textarea rows={6} placeholder='请输入公告内容' {...field} />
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
