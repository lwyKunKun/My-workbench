import { adminRequest } from './client';
import { requestTable } from './system';

/** GitHub 项目 */
export type GitHubRepo = {
  id?: number;
  owner?: string;
  repoName?: string;
  repoUrl: string;
  title: string;
  description?: string;
  language?: string;
  stars?: number;
  tags?: string;
  readmeContent?: string;
  syncRag?: string;
  ragStatus?: string;
  sortOrder?: number;
  createBy?: string;
};

/** 任务待办 */
export type Task = {
  id?: number;
  userId?: number;
  title: string;
  content?: string;
  status?: string; // 0 未完成 1 已完成
  priority?: string; // 0 高 1 中 2 低
  dueTime?: string;
  remindTime?: string;
  remindSent?: string;
  completedTime?: string;
  tags?: string;
  remark?: string;
};

/** 任务提醒 */
export type TaskReminder = {
  id?: number;
  taskId: number;
  userId: number;
  title?: string;
  content?: string;
  readFlag?: string;
  createTime?: string;
};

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
