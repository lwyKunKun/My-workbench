import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlarmClock, CalendarClock, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteTasks, listTasks } from '@/admin/pw-api/task'
import type { Task, TaskPriority, TaskStatus } from '@/admin/pw-api/types'
import { formatDate } from '@/admin/pw-lib/format'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'
import { TaskDialog } from './components/task-dialog'
import { isOverdue, priorityBadgeClass, TASK_PRIORITY_META, TASK_STATUS_LABEL } from './lib'

const STATUS_ALL = 'all'
const PRIORITY_ALL = 'all'

/** 控制台任务管理页(菜单 /task):筛选 + 服务端分页表格 */
export function TaskManagement({
  initialEditId,
}: {
  /** 工作台「编辑」跳转带入的任务 id */
  initialEditId?: number
}) {
  const queryClient = useQueryClient()
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<TaskStatus | typeof STATUS_ALL>(STATUS_ALL)
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | typeof PRIORITY_ALL>(PRIORITY_ALL)
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(initialEditId != null)
  const [editId, setEditId] = useState<number | null>(initialEditId ?? null)
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['tasks', pagination, keyword, statusFilter, priorityFilter],
    queryFn: () =>
      listTasks({
        ...pagination,
        keyword: keyword || undefined,
        status: statusFilter === STATUS_ALL ? undefined : statusFilter,
        priority: priorityFilter === PRIORITY_ALL ? undefined : priorityFilter,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] })
  }

  const openCreate = () => {
    setEditId(null)
    setDialogOpen(true)
  }

  const openEdit = (id?: number) => {
    if (id == null) return
    setEditId(id)
    setDialogOpen(true)
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteTasks(id),
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidate()
    },
  })

  const handleSearch = () => {
    setKeyword(keywordInput.trim())
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  const resetSearch = () => {
    setKeywordInput('')
    setKeyword('')
    setStatusFilter(STATUS_ALL)
    setPriorityFilter(PRIORITY_ALL)
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='任务管理'
      description='个人待办与到期提醒;工作台「待办」页为同一份数据的快速视图'
      actions={
        <Button onClick={openCreate}>
          <Plus />
          新增任务
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='标题或备注关键词'
          className='w-64'
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Button onClick={handleSearch}>
          <Search />
          搜索
        </Button>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as TaskStatus | typeof STATUS_ALL)
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-[110px]'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={STATUS_ALL}>全部状态</SelectItem>
            <SelectItem value='0'>{TASK_STATUS_LABEL['0']}</SelectItem>
            <SelectItem value='1'>{TASK_STATUS_LABEL['1']}</SelectItem>
            <SelectItem value='2'>{TASK_STATUS_LABEL['2']}</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={priorityFilter}
          onValueChange={(v) => {
            setPriorityFilter(v as TaskPriority | typeof PRIORITY_ALL)
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-[110px]'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={PRIORITY_ALL}>全部优先级</SelectItem>
            <SelectItem value='2'>{TASK_PRIORITY_META['2'].label}</SelectItem>
            <SelectItem value='1'>{TASK_PRIORITY_META['1'].label}</SelectItem>
            <SelectItem value='0'>{TASK_PRIORITY_META['0'].label}</SelectItem>
          </SelectContent>
        </Select>
        <Button variant='outline' onClick={resetSearch}>
          重置
        </Button>
      </div>

      <div className='rounded-xl border border-border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>任务</TableHead>
              <TableHead className='w-24'>状态</TableHead>
              <TableHead className='w-20'>优先级</TableHead>
              <TableHead className='w-56'>截止 · 提醒</TableHead>
              <TableHead className='w-40'>标签</TableHead>
              <TableHead className='w-36'>更新时间</TableHead>
              <TableHead className='w-24 text-right'>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className='h-32 text-center'>
                  加载中...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className='h-32 text-center text-muted-foreground'
                >
                  还没有任务,点击右上角「新增任务」创建
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const tags = splitTags(row.tags)
                const overdue = isOverdue(row)
                return (
                  <TableRow key={row.id}>
                    <TableCell className='max-w-[420px]'>
                      <button
                        type='button'
                        className='truncate text-left font-medium text-foreground hover:underline'
                        onClick={() => openEdit(row.id)}
                      >
                        {row.title}
                      </button>
                      {row.content && (
                        <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                          {row.content}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className='text-sm text-muted-foreground'>
                        {TASK_STATUS_LABEL[row.status ?? '0']}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={cn(
                          'rounded-full px-1.5 py-0 text-[10px] font-normal',
                          priorityBadgeClass(row.priority)
                        )}
                      >
                        {TASK_PRIORITY_META[row.priority ?? '1'].label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className='flex flex-col gap-0.5 text-xs'>
                        {row.dueTime ? (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 font-mono',
                              overdue
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-muted-foreground'
                            )}
                          >
                            <CalendarClock className='size-3' />
                            {formatDate(row.dueTime).slice(0, 16)}
                          </span>
                        ) : (
                          <span className='text-muted-foreground'>未设置截止</span>
                        )}
                        {row.remindTime && (
                          <span className='inline-flex items-center gap-1 font-mono text-muted-foreground'>
                            <AlarmClock className='size-3' />
                            {formatDate(row.remindTime).slice(0, 16)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {tags.length === 0 ? (
                        <span className='text-xs text-muted-foreground'>-</span>
                      ) : (
                        <div className='flex flex-wrap items-center gap-1'>
                          {tags.slice(0, 3).map((tag) => (
                            <Badge
                              key={tag}
                              variant='outline'
                              className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                            >
                              #{tag}
                            </Badge>
                          ))}
                          {tags.length > 3 && (
                            <span className='text-[10px] text-muted-foreground'>
                              +{tags.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='font-mono text-xs text-muted-foreground'>
                      {formatDate(row.updateTime).slice(0, 16)}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex items-center justify-end gap-1'>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground'
                              onClick={() => openEdit(row.id)}
                            >
                              <Pencil className='size-4' />
                              <span className='sr-only'>编辑</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>编辑</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className='size-4' />
                              <span className='sr-only'>删除</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>删除</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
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

      <TaskDialog
        key={`${editId ?? 'create'}-${dialogOpen ? 'open' : 'closed'}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        taskId={editId}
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
