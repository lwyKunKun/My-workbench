import { useState } from 'react'
import { useNavigate } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { addTask, changeTaskStatus, deleteTasks, listTasks } from '@/admin/pw-api/task'
import type { Task } from '@/admin/pw-api/types'
import { formatDate } from '@/admin/pw-lib/format'
import { splitTags } from '@/admin/pw-lib/tags'
import { stripMarkdownTitle } from '@/admin/pw-lib/markdown-title'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'
import {
  isOverdue,
  priorityBadgeClass,
  resolveTaskListParams,
  TASKS_FILTERS,
  TASK_PRIORITY_META,
  type TasksFilter,
} from './lib'

/**
 * 工作台「待办」页(/tasks):快速添加 + 状态筛选 + 任务卡片。
 * 编辑走控制台 /task?id=,保持工作台轻量。
 */
export function TasksWorkspace() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<TasksFilter>('today')
  const [quickTitle, setQuickTitle] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 20 })
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['tasks', 'workspace', filter, pagination],
    queryFn: () =>
      listTasks({ ...pagination, ...resolveTaskListParams(filter) }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0
  const openCount = rows.filter((t) => t.status !== '2').length

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] })
  }

  const quickAddMutation = useMutation({
    mutationFn: (title: string) => addTask({ title, status: '0', priority: '1' }),
    onSuccess: () => {
      toast.success('已添加待办')
      setQuickTitle('')
      invalidate()
    },
  })

  const toggleMutation = useMutation({
    mutationFn: (task: Task) =>
      changeTaskStatus(task.id as number, task.status === '2' ? '0' : '2'),
    onSuccess: () => invalidate(),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteTasks(id),
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidate()
    },
  })

  const handleQuickAdd = () => {
    const title = quickTitle.trim()
    if (!title) return
    quickAddMutation.mutate(title)
  }

  const changeFilter = (next: TasksFilter) => {
    setFilter(next)
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='待办'
      description='今日要事与到期提醒;点击卡片标题进入控制台编辑'
      actions={
        <Button
          variant='outline'
          onClick={() => void navigate({ to: '/task' })}
        >
          <Pencil />
          管理任务
        </Button>
      }
    >
      {/* 快速添加:回车即建,默认待办/中优先级 */}
      <div className='flex items-center gap-2'>
        <Input
          placeholder='添加一条待办,Enter 快速创建…'
          className='max-w-xl'
          value={quickTitle}
          disabled={quickAddMutation.isPending}
          onChange={(e) => setQuickTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              handleQuickAdd()
            }
          }}
        />
        <Button
          onClick={handleQuickAdd}
          disabled={!quickTitle.trim() || quickAddMutation.isPending}
        >
          <Plus />
          添加
        </Button>
      </div>

      {/* 状态筛选页签 */}
      <div className='flex flex-wrap items-center gap-1.5'>
        {TASKS_FILTERS.map((item) => (
          <button
            key={item.value}
            type='button'
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm transition-colors',
              filter === item.value
                ? 'border-transparent bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'text-muted-foreground hover:border-border hover:text-foreground'
            )}
            onClick={() => changeFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
        <span className='ms-auto text-xs text-muted-foreground'>
          {isLoading ? '加载中…' : `共 ${total} 项 · 本页未完成 ${openCount} 项`}
        </span>
      </div>

      {/* 任务卡片列表 */}
      <div className='flex flex-col gap-2'>
        {rows.length === 0 && !isLoading ? (
          <div className='rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground'>
            这里还没有任务。输入框回车即可快速添加。
          </div>
        ) : (
          rows.map((task) => {
            const done = task.status === '2'
            const overdue = isOverdue(task)
            const tags = splitTags(task.tags)
            return (
              <div
                key={task.id}
                className='group flex items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/30'
              >
                <button
                  type='button'
                  aria-label={done ? '标记为待办' : '标记为已完成'}
                  className='mt-0.5 shrink-0'
                  disabled={toggleMutation.isPending}
                  onClick={() => toggleMutation.mutate(task)}
                >
                  {done ? (
                    <CheckCircle2 className='size-5 text-emerald-600 dark:text-emerald-400' />
                  ) : (
                    <Circle className='size-5 text-muted-foreground/60 transition-colors hover:text-foreground' />
                  )}
                </button>
                <div className='min-w-0 flex-1'>
                  <div className='flex items-center gap-2'>
                    <button
                      type='button'
                      className='truncate text-left text-sm font-medium text-foreground hover:underline'
                      onClick={() =>
                        void navigate({
                          to: '/task',
                          search: { id: task.id },
                        })
                      }
                    >
                      {task.title}
                    </button>
                    <Badge
                      variant='outline'
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0 text-[10px] font-normal',
                        priorityBadgeClass(task.priority)
                      )}
                    >
                      {TASK_PRIORITY_META[task.priority ?? '1'].label}
                    </Badge>
                  </div>
                  {task.content && (
                    <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                      {stripMarkdownTitle(task.content, 80)}
                    </p>
                  )}
                  <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]'>
                    {task.dueTime && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-mono',
                          overdue
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-muted-foreground'
                        )}
                      >
                        <CalendarClock className='size-3' />
                        截止 {formatDate(task.dueTime).slice(0, 16)}
                        {overdue && !done && ' · 已逾期'}
                      </span>
                    )}
                    {task.remindTime && (
                      <span className='inline-flex items-center gap-1 font-mono text-muted-foreground'>
                        <AlarmClock className='size-3' />
                        提醒 {formatDate(task.remindTime).slice(0, 16)}
                      </span>
                    )}
                    {task.remindTime && task.remindSent === '0' && (
                      <span className='inline-flex items-center gap-1 text-amber-700 dark:text-amber-400'>
                        <BellRing className='size-3' />
                        待提醒
                      </span>
                    )}
                    {tags.slice(0, 3).map((tag) => (
                      <span key={tag} className='text-muted-foreground'>
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className='flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='size-7 text-muted-foreground'
                    aria-label='去控制台编辑'
                    onClick={() =>
                      void navigate({ to: '/task', search: { id: task.id } })
                    }
                  >
                    <Pencil className='size-3.5' />
                  </Button>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='size-7 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                    aria-label='删除任务'
                    onClick={() => setDeleteTarget(task)}
                  >
                    <Trash2 className='size-3.5' />
                  </Button>
                </div>
              </div>
            )
          })
        )}
      </div>

      <ServerPagination
        total={total}
        pageNum={pagination.pageNum}
        pageSize={pagination.pageSize}
        disabled={isFetching}
        onPageChange={(pageNum) =>
          setPagination((p) => ({ ...p, pageNum }))
        }
        onPageSizeChange={(pageSize) =>
          setPagination({ pageNum: 1, pageSize })
        }
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除任务'
        desc={`确定删除「${deleteTarget?.title ?? ''}」吗？其站内提醒记录会一并清理。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget?.id != null) {
            deleteMutation.mutate(deleteTarget.id)
          }
        }}
      />
    </PageShell>
  )
}
