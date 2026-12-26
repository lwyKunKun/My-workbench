import type {
  Task,
  TaskListParams,
  TaskReminder,
  TaskReminderListParams,
} from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

export function listTasks(params: TaskListParams = {}) {
  return requestTable<Task>({ url: '/task/list', method: 'get', params })
}

export function getTask(id: number) {
  return request<Task>({ url: `/task/${id}`, method: 'get' })
}

export function addTask(data: Partial<Task>) {
  return request<Task>({ url: '/task', method: 'post', data })
}

export function updateTask(data: Partial<Task>) {
  return request<void>({ url: '/task', method: 'put', data })
}

export function deleteTasks(ids: number | number[] | string) {
  return request<void>({
    url: `/task/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

/** 切换任务状态(0待办 1进行中 2已完成) */
export function changeTaskStatus(id: number, status: Task['status']) {
  return request<void>({ url: `/task/${id}/status`, method: 'put', params: { status } })
}

export function listReminders(params: TaskReminderListParams = {}) {
  return requestTable<TaskReminder>({
    url: '/task/reminder/list',
    method: 'get',
    params,
  })
}

export function getUnreadReminderCount() {
  return request<number>({ url: '/task/reminder/unread-count', method: 'get' })
}

/** 标记提醒已读(传 ids 标记指定项,或 all=true 标记全部未读;幂等) */
export function markRemindersRead(data: { ids?: number[]; all?: boolean } = {}) {
  return request<void>({ url: '/task/reminder/read', method: 'put', data })
}
