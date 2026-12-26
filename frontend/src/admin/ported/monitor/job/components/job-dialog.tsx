import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addJob, updateJob } from '@/admin/pw-api/job'
import type { SysJob } from '@/admin/pw-api/types'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Textarea } from '@/admin/components/ui/textarea'

interface JobDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  job: SysJob | null
}

const schema = z.object({
  jobName: z.string().min(1, '请输入任务名称').max(64, '任务名称过长'),
  jobGroup: z.string().min(1, '请选择任务分组'),
  invokeTarget: z.string().min(1, '请输入调度目标').max(500, '调度目标过长'),
  cronExpression: z.string().min(1, '请输入 Cron 表达式').max(255, '表达式过长'),
  misfirePolicy: z.enum(['1', '2', '3']),
  concurrent: z.enum(['0', '1']),
  remark: z.string().max(500, '备注过长').optional(),
})

/** 简单 cron 结构校验(6-7 段空格分隔) */
function isCronLike(value: string): boolean {
  const parts = value.trim().split(/\s+/)
  return parts.length >= 6 && parts.length <= 7
}

export function JobDialog({ open, onOpenChange, job }: JobDialogProps) {
  const isEdit = !!job
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(
      schema.refine((v) => isCronLike(v.cronExpression), {
        message: 'Cron 表达式格式不正确(6-7 个空格分隔的字段)',
        path: ['cronExpression'],
      })
    ),
    defaultValues: {
      jobName: '',
      jobGroup: 'DEFAULT',
      invokeTarget: '',
      cronExpression: '',
      misfirePolicy: '3',
      concurrent: '1',
      remark: '',
    },
  })

  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (!justOpened && form.formState.isDirty) return
    form.reset({
      jobName: job?.jobName ?? '',
      jobGroup: job?.jobGroup ?? 'DEFAULT',
      invokeTarget: job?.invokeTarget ?? '',
      cronExpression: job?.cronExpression ?? '',
      misfirePolicy: (job?.misfirePolicy ?? '3') as '1' | '2' | '3',
      concurrent: (job?.concurrent ?? '1') as '0' | '1',
      remark: job?.remark ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: SysJob = {
        ...values,
        remark: values.remark ?? '',
      }
      return isEdit
        ? updateJob({ jobId: job!.jobId, ...payload })
        : addJob(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改任务' : '新增任务'}</DialogTitle>
          <DialogDescription>
            调度目标形如 demoTask.run('参数'),基于 Quartz JDBC 集群调度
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
                name='jobName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>任务名称</FormLabel>
                    <FormControl>
                      <Input placeholder='如:数据同步任务' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='jobGroup'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>任务分组</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value='DEFAULT'>默认</SelectItem>
                        <SelectItem value='SYSTEM'>系统</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name='invokeTarget'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>调度目标</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="如 demoTask.run('参数')"
                      className='font-mono'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='cronExpression'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cron 表达式</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='如 0 0/30 * * * ?'
                      className='font-mono'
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
                name='misfirePolicy'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>错过触发策略</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value='1'>立即执行</SelectItem>
                        <SelectItem value='2'>执行一次</SelectItem>
                        <SelectItem value='3'>放弃执行</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='concurrent'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>是否并发执行</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value='0'>允许</SelectItem>
                        <SelectItem value='1'>禁止</SelectItem>
                      </SelectContent>
                    </Select>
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
                    <Textarea rows={2} placeholder='选填' {...field} />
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
