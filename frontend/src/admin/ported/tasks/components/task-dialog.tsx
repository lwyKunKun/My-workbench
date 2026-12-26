import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { addTask, getTask, updateTask } from '@/admin/pw-api/task'
import type { Task, TaskPriority, TaskStatus } from '@/admin/pw-api/types'
import {
  Button,
} from '@/admin/components/ui/button'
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
import { Textarea } from '@/admin/components/ui/textarea'
import { TASK_PRIORITY_META, TASK_STATUS_LABEL } from '../lib'

interface TaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑时传任务 id;新增传 null */
  taskId: number | null
}

const schema = z.object({
  title: z.string().min(1, '请输入任务标题').max(200, '标题过长'),
  content: z.string().max(10000, '备注过长').optional(),
  status: z.enum(['0', '1', '2']),
  priority: z.enum(['0', '1', '2']),
  dueTime: z.string().optional(),
  remindTime: z.string().optional(),
  tags: z.string().max(500, '标签过长').optional(),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = {
  title: '',
  content: '',
  status: '0',
  priority: '1',
  dueTime: '',
  remindTime: '',
  tags: '',
}

/** ISO 时间 → datetime-local 值(yyyy-MM-ddTHH:mm),空值返回 '' */
function toLocalInput(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function toFormValues(task: Task | null): FormValues {
  if (!task) return { ...emptyValues }
  return {
    title: task.title ?? '',
    content: task.content ?? '',
    status: (task.status ?? '0') as TaskStatus,
    priority: (task.priority ?? '1') as TaskPriority,
    dueTime: toLocalInput(task.dueTime),
    remindTime: toLocalInput(task.remindTime),
    tags: task.tags ?? '',
  }
}

/**
 * 新增/编辑任务:标题/备注/状态/优先级/截止时间/提醒时间/标签。
 * relType/relId 为预留关联字段,本期不在表单展示。
 */
export function TaskDialog({ open, onOpenChange, taskId }: TaskDialogProps) {
  const isEdit = taskId != null
  const queryClient = useQueryClient()

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  })

  const detailQuery = useQuery({
    queryKey: ['task', taskId],
    queryFn: () => getTask(taskId as number),
    enabled: open && taskId != null,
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
    form.reset(toFormValues(detailQuery.data ?? null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detailQuery.data])

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const toIso = (v?: string) =>
        v ? new Date(v).toISOString() : null
      const payload: Partial<Task> = {
        title: values.title,
        content: values.content ?? '',
        status: values.status,
        priority: values.priority,
        dueTime: toIso(values.dueTime),
        remindTime: toIso(values.remindTime),
        tags: values.tags ?? '',
        ...(taskId != null ? { id: taskId } : {}),
      }
      if (isEdit) {
        await updateTask(payload)
        return
      }
      await addTask(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? '任务已保存' : '任务已创建')
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['task'] })
      onOpenChange(false)
    },
  })

  const statusOptions: Array<{ value: TaskStatus }> = [
    { value: '0' },
    { value: '1' },
    { value: '2' },
  ]
  const priorityOptions: Array<{ value: TaskPriority }> = [
    { value: '2' },
    { value: '1' },
    { value: '0' },
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !saveMutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[560px]'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑任务' : '新增任务'}</DialogTitle>
          <DialogDescription>
            提醒时间可留空(不提醒);已触发过提醒的任务修改提醒时间后会重新提醒。
          </DialogDescription>
        </DialogHeader>

        {isEdit && detailQuery.isError ? (
          <div className='flex h-32 flex-col items-center justify-center gap-2 text-center'>
            <p className='text-sm text-muted-foreground'>任务详情加载失败</p>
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
              <FormField
                control={form.control}
                name='title'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>标题</FormLabel>
                    <FormControl>
                      <Input placeholder='要做什么' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name='content'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>备注</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={3}
                        className='field-sizing-fixed'
                        placeholder='补充说明,支持 Markdown'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className='grid grid-cols-2 gap-4'>
                <FormField
                  control={form.control}
                  name='status'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>状态</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {statusOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {TASK_STATUS_LABEL[o.value]}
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
                  name='priority'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>优先级</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {priorityOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {TASK_PRIORITY_META[o.value].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className='grid grid-cols-2 gap-4'>
                <FormField
                  control={form.control}
                  name='dueTime'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>截止时间</FormLabel>
                      <FormControl>
                        <Input type='datetime-local' {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='remindTime'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>提醒时间</FormLabel>
                      <FormControl>
                        <Input type='datetime-local' {...field} />
                      </FormControl>
                      <FormDescription className='text-[11px]'>
                        留空不提醒
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name='tags'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>标签</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='工作,学习(逗号分隔)'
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
