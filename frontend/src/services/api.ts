// API 调用层——前端只经此层访问后端；类型来自 ../types

import type {
  ActLog, AuthorityRules, Book, BookshelfData, CategoryInfo, ChatMessage, ChatSession, ToolInvocation,
  CheckItem, DashboardStats, DispatchOrder, AgentRun, FileNode, Health, Idea, IdeaPage, OverviewData, Panel, ProjectEntry, TrashItem,
  PermissionRequest, Scene, SceneTask, Scorecard, Settings, WriteLog,
} from '../types/api';

export interface AuthUser {
  id: number;
  username: string;
  role: 'admin' | 'user';
  displayName: string;
}

const TOKEN_KEY = 'wb_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** 401 统一信号：App 捕获后回到登录页。 */
export class Unauthorized extends Error {}

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  const t = tokenStore.get();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function handle<T>(res: Response, path: string): Promise<T> {
  if (res.status === 401) {
    tokenStore.clear();
    throw new Unauthorized('请先登录');
  }
  if (!res.ok) {
    // 后端错误体带中文原因时优先展示
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) throw new Error(body.error);
    } catch (e) {
      if (e instanceof Error && !(e instanceof SyntaxError)) throw e;
    }
    throw new Error(`${path} → ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function get<T>(path: string): Promise<T> {
  return handle<T>(await fetch(path, { headers: authHeaders() }), path);
}

async function post<T>(path: string, body: unknown): Promise<T> {
  return handle<T>(await fetch(path, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  }), path);
}

async function put<T>(path: string, body: unknown): Promise<T> {
  return handle<T>(await fetch(path, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(body),
  }), path);
}

async function del<T>(path: string): Promise<T> {
  return handle<T>(await fetch(path, { method: 'DELETE', headers: authHeaders() }), path);
}

export const api = {
  health: () => get<Health>('/api/health'),
  scenes: () => get<Scene[]>('/api/scenes'),
  scene: (id: string) => get<Scene>(`/api/scenes/${id}`),
  panels: (sceneId: string) => get<Panel[]>(`/api/scenes/${sceneId}/panels`),
  fsTree: (sceneId: string) =>
    get<{ scene: string; root: FileNode }>(`/api/fs/tree?scene=${encodeURIComponent(sceneId)}`),
  // name 相对场景记忆目录，如 "身份卡.md" 或 "项目记忆/xx.md"
  sceneFile: (sceneId: string, name: string) =>
    get<{ scene: string; name: string; content: string }>(
      `/api/memory/${encodeURIComponent(sceneId)}/file?name=${encodeURIComponent(name)}`,
    ),
  enterScene: (sceneId: string) =>
    post<ActLog>('/api/actlog/enter-scene', { sceneId, actor: 'user' }),
  recentActs: (sceneId: string, limit = 50) =>
    get<ActLog[]>(`/api/actlog/recent?scene=${encodeURIComponent(sceneId)}&limit=${limit}`),
  chatSessions: (sceneId: string) =>
    get<ChatSession[]>(`/api/chat/sessions?scene=${encodeURIComponent(sceneId)}`),
  createChatSession: (sceneId: string) =>
    post<ChatSession>('/api/chat/sessions', { sceneId }),
  chatMessages: (sessionId: string) =>
    get<ChatMessage[]>(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`),
  chatTools: (sessionId: string) =>
    get<ToolInvocation[]>(`/api/chat/sessions/${encodeURIComponent(sessionId)}/tools`),
  pinSession: (sessionId: string, pinned: boolean) =>
    post<{ pinned: boolean }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}/${pinned ? 'pin' : 'unpin'}`, {}),
  pendingPermissions: (sessionId?: string) =>
    get<PermissionRequest[]>(
      '/api/chat/permissions' + (sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''),
    ),
  decidePermission: (id: string, approve: boolean) =>
    post<{ id: string; approved: boolean; feedback: string }>(
      `/api/chat/permissions/${encodeURIComponent(id)}/decide`, { approve }),
  recentWrites: (sceneId?: string, limit = 50) =>
    get<WriteLog[]>(`/api/writes?limit=${limit}` + (sceneId ? `&scene=${encodeURIComponent(sceneId)}` : '')),
  dispatches: (sceneId?: string, limit = 50) =>
    get<DispatchOrder[]>(`/api/dispatch?limit=${limit}` + (sceneId ? `&scene=${encodeURIComponent(sceneId)}` : '')),
  createDispatch: (fromScene: string, toScene: string, topic: string, body: string) =>
    post<DispatchOrder>('/api/dispatch', { fromScene, toScene, topic, body }),
  ackDispatch: (hash: string, conclusion: string) =>
    post<DispatchOrder>(`/api/dispatch/${encodeURIComponent(hash)}/ack`, { conclusion }),
  ideas: (opts: { status?: string; q?: string; page?: number; size?: number } = {}) => {
    const sp = new URLSearchParams();
    if (opts.status) sp.set('status', opts.status);
    if (opts.q) sp.set('q', opts.q);
    sp.set('page', String(opts.page ?? 1));
    sp.set('size', String(opts.size ?? 10));
    return get<IdeaPage>(`/api/ideas?${sp}`);
  },
  addIdea: (text: string, tags?: string) =>
    post<Idea>('/api/ideas', { text, tags }),
  updateIdea: (id: number, fields: { text?: string; tags?: string; status?: string; advice?: string }) =>
    put<Idea>(`/api/ideas/${id}`, fields),
  setIdeaStatus: (id: number, status: string) =>
    post<Idea>(`/api/ideas/${id}/status`, { status }),
  setIdeaAdvice: (id: number, advice: string) =>
    post<Idea>(`/api/ideas/${id}/advice`, { advice }),
  appendIdeaRound: (id: number, user: string, ai?: string) =>
    post<Idea>(`/api/ideas/${id}/round`, { user, ai: ai || '' }),
  deleteIdea: (id: number) => del<{ deleted: number }>(`/api/ideas/${id}`),
  exportIdeas: (opts: { status?: string; q?: string } = {}) =>
    post<{ count: number; path: string; markdown: string }>('/api/ideas/export', opts),
  doctor: (sceneId: string) => get<CheckItem[]>(`/api/doctor/${encodeURIComponent(sceneId)}`),
  dashboard: () => get<DashboardStats>('/api/dashboard'),
  settings: () => get<Settings>('/api/settings'),
  scorecards: () => get<Scorecard[]>('/api/scorecards'),
  buildWeekly: () => post<{ result: string }>('/api/review/weekly', {}),
  overview: () => get<OverviewData>('/api/overview'),
  authorityRules: () => get<AuthorityRules>('/api/authority/rules'),
  trash: () => get<TrashItem[]>('/api/trash'),
  updateSettings: (fields: { model?: string; baseUrl?: string; apiKey?: string }) =>
    post<{ updated: boolean }>('/api/settings', fields),
  agentRuns: (scene?: string, limit = 20) =>
    get<AgentRun[]>(`/api/agent/runs?limit=${limit}` + (scene ? `&scene=${encodeURIComponent(scene)}` : '')),
  agentRun: (sceneId: string, task?: string) =>
    post<AgentRun>('/api/agent/run', { sceneId, task: task || undefined }),
  agentPatrol: () => post<{ accepted: boolean; note: string }>('/api/agent/patrol', {}),
  projectList: (sceneId: string, dir: string) =>
    get<ProjectEntry[]>(`/api/project/list?scene=${encodeURIComponent(sceneId)}&dir=${encodeURIComponent(dir)}`),
  projectCreate: (sceneId: string, dir: string, name: string, kind: 'dir' | 'file') =>
    post<{ created: boolean }>('/api/project/create',
      { scene: sceneId, dir, name, kind, content: kind === 'file' ? '' : undefined }),
  projectUpload: async (sceneId: string, dir: string, file: globalThis.File) => {
    const fd = new FormData();
    fd.append('scene', sceneId);
    fd.append('dir', dir);
    fd.append('file', file);
    // ⚠ 不能用 authHeaders()：它强制 application/json 会覆盖 FormData 的
    // multipart boundary，后端 MultipartFile 解析不到文件。只带 Authorization。
    const t = tokenStore.get();
    const headers: Record<string, string> = t ? { Authorization: `Bearer ${t}` } : {};
    const res = await fetch('/api/project/upload', { method: 'POST', headers, body: fd });
    return handle<{ uploaded: string; size: number }>(res, '/api/project/upload');
  },
  projectDelete: (sceneId: string, path: string) =>
    post<{ deleted: boolean }>('/api/project/delete', { scene: sceneId, path }),
  projectRename: (sceneId: string, path: string, name: string) =>
    post<{ renamed: boolean }>('/api/project/rename', { scene: sceneId, path, name }),
  projectRawBlob: (sceneId: string, path: string) => {
    const url = `/api/project/raw?scene=${encodeURIComponent(sceneId)}&path=${encodeURIComponent(path)}`;
    return fetch(url, { headers: authHeaders() });
  },
  restoreTrash: (name: string) =>
    post<{ result: string }>(`/api/trash/${encodeURIComponent(name)}/restore`, {}),
  categories: () => get<CategoryInfo[]>('/api/categories'),
  createCategory: (name: string) => post<CategoryInfo>('/api/categories', { name }),
  deleteCategory: (id: number) => del<{ deleted: number }>(`/api/categories/${id}`),
  renameCategory: async (id: number, name: string) => {
    const path = `/api/categories/${id}/rename`;
    const res = await fetch(path, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    return handle<{ renamed: boolean }>(res, path);
  },
  renameScene: (sceneId: string, name: string) =>
    post<Scene>(`/api/scenes/${encodeURIComponent(sceneId)}/rename`, { name }),
  deleteScene: async (sceneId: string) => {
    const path = `/api/scenes/${encodeURIComponent(sceneId)}`;
    const res = await fetch(path, { method: 'DELETE', headers: authHeaders() });
    return handle<{ result: string }>(res, path);
  },
  moveSceneCategory: async (sceneId: string, category: string) => {
    const path = `/api/scenes/${encodeURIComponent(sceneId)}/category`;
    const res = await fetch(path, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ category }),
    });
    return handle<{ moved: string; category: string }>(res, path);
  },
  memoryWrite: (path: string, content: string) =>
    post<{ result: string }>('/api/memory/write', { path, content }),
  fsRead: (path: string) => get<{ path: string; content: string }>(
    `/api/fs/read?path=${encodeURIComponent(path)}`),
  books: () => get<BookshelfData>('/api/books'),
  createBook: (fields: { title: string; author?: string; totalPage?: number; status?: string; cover?: string }) =>
    post<Book>('/api/books', fields),
  bookContent: (path: string) =>
    get<{ title: string; body: string }>(`/api/books/${encodeURIComponent(path)}/content`),
  bookProgress: (path: string, currentPage: number) =>
    post<Book>(`/api/books/${encodeURIComponent(path)}/progress`, { currentPage }),
  register: (username: string, password: string, displayName?: string) =>
    post<{ token: string; user: AuthUser }>('/api/auth/register',
      { username, password, displayName }),
  login: (username: string, password: string) =>
    post<{ token: string; user: AuthUser }>('/api/auth/login', { username, password }),
  me: () => get<AuthUser>('/api/auth/me'),

  // ---- 场景待办（与后台「任务管理」共用 pw_task 单一真源）----
  sceneTasks: () =>
    get<{ items: SceneTask[] }>('/api/scene-task'),
  sceneTaskAdd: (title: string) =>
    post<SceneTask>('/api/scene-task', { title }),
  sceneTaskUpdate: (id: number, fields: { title?: string; done?: boolean }) =>
    put<SceneTask>(`/api/scene-task/${id}`, fields),
  sceneTaskDelete: (id: number) =>
    del<{ deleted: number }>(`/api/scene-task/${id}`),
};

/** SSE 流也要带 token。 */
export function authedStreamUrl(): Record<string, string> {
  const t = tokenStore.get();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/**
 * 发消息并消费 SSE 流（fetch + ReadableStream 手动分帧）。
 * onEvent(event, text)：event = token / done / error。
 * 用户中途「停止」用 AbortController 传 signal。
 */
export async function streamChat(
  sessionId: string,
  content: string,
  onEvent: (event: string, text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api/chat/sessions/${encodeURIComponent(sessionId)}/send`, {
    method: 'POST',
    headers: { ...authHeaders() },
    body: JSON.stringify({ content }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`send → ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const frames = buf.split('\n\n');
    buf = frames.pop() ?? '';
    for (const frame of frames) {
      let event = 'message';
      let data = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data = line.slice(5).trim();
      }
      if (!data) continue;
      try {
        const parsed = JSON.parse(data) as { text?: string };
        onEvent(event, parsed.text ?? '');
      } catch { /* 非法帧跳过 */ }
    }
  }
}
