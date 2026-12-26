import type { Task, TaskListParams, TaskPriority, TaskStatus } from '@/admin/pw-api/types'

/** 工作台/控制台共用的任务筛选页签与文案映射 */

/** 筛选页签:today 今日(含逾期) / overdue 逾期 / todo 待办 / doing 进行中 / done 已完成 / all 全部 */
export type TasksFilter = 'today' | 'overdue' | 'todo' | 'doing' | 'done' | 'all'

export const TASKS_FILTERS: Array<{ value: TasksFilter; label: string }> = [
  { value: 'today', label: '今日' },
  { value: 'overdue', label: '逾期' },
  { value: 'todo', label: '待办' },
  { value: 'doing', label: '进行中' },
  { value: 'done', label: '已完成' },
  { value: 'all', label: '全部' },
]

/** 筛选页签 → 列表接口参数 */
export function resolveTaskListParams(filter: TasksFilter): TaskListParams {
  switch (filter) {
    case 'today':
      return { scope: 'today' }
    case 'overdue':
      return { scope: 'overdue' }
    case 'todo':
      return { status: '0' }
    case 'doing':
      return { status: '1' }
    case 'done':
      return { status: '2' }
    case 'all':
      return {}
  }
}

/** 状态文案 */
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  '0': '待办',
  '1': '进行中',
  '2': '已完成',
}

/** 优先级文案与徽章配色(高=琥珀小面积点缀,中/低保持中性灰) */
export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; className: string }
> = {
  '2': {
    label: '高',
    className:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  },
  '1': { label: '中', className: 'text-muted-foreground' },
  '0': { label: '低', className: 'text-muted-foreground/70' },
}

export function priorityBadgeClass(priority?: TaskPriority): string {
  return TASK_PRIORITY_META[priority ?? '1'].className
}

/** 是否逾期:有截止时间、未完成且已过期 */
export function isOverdue(task: Pick<Task, 'dueTime' | 'status'>): boolean {
  if (!task.dueTime || task.status === '2') return false
  return new Date(task.dueTime).getTime() < Date.now()
}
