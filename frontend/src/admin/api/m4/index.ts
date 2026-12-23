import type { GitHubRepo, Task, TaskReminder } from './types';
import { adminRequest } from '../client';
import { requestTable } from '../system';

/** GitHub 项目 */

/** 任务待办 */

/** 任务提醒 */

// ---------- GitHub 项目库 ----------

export function listGithubRepo(params?: {
  keyword?: string;
  language?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<GitHubRepo>('/github/repo/list', params);
}

export function addGithubRepo(data: GitHubRepo) {
  return adminRequest<void>('/github/repo', { method: 'POST', body: JSON.stringify(data) });
}

export function updateGithubRepo(data: GitHubRepo) {
  return adminRequest<void>('/github/repo', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteGithubRepo(ids: number[]) {
  return adminRequest<void>(`/github/repo/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 任务待办 ----------

export function listTask(params?: {
  status?: string;
  priority?: string;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<Task>('/task/list', params);
}

export function addTask(data: Partial<Task>) {
  return adminRequest<void>('/task', { method: 'POST', body: JSON.stringify(data) });
}

export function updateTask(data: Partial<Task>) {
  return adminRequest<void>('/task', { method: 'PUT', body: JSON.stringify(data) });
}

export function changeTaskStatus(id: number, status: '0' | '1') {
  return adminRequest<void>(`/task/${id}/status?status=${status}`, { method: 'PUT' });
}

export function deleteTask(ids: number[]) {
  return adminRequest<void>(`/task/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 提醒 ----------

export function listTaskReminder(readFlag?: string) {
  const qs = readFlag ? `?readFlag=${readFlag}` : '';
  return adminRequest<TaskReminder[]>(`/task/reminder/list${qs}`);
}

export function unreadReminderCount() {
  return adminRequest<number>('/task/reminder/unread-count');
}

export function markRemindersRead(body: { all?: boolean; ids?: number[] }) {
  return adminRequest<void>('/task/reminder/read', { method: 'PUT', body: JSON.stringify(body) });
}

export * from './types';
