/** 类型声明（m4）—— 与请求函数分离；请求见 index.ts */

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

export type TaskReminder = {
  id?: number;
  taskId: number;
  userId: number;
  title?: string;
  content?: string;
  readFlag?: string;
  createTime?: string;
};
