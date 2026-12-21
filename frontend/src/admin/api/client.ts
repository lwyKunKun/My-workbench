/** 后台 API 客户端：业务码 200 + Bearer token（Sa-Token）。 */

const TOKEN_KEY = 'wb_admin_token';

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export type R<T> = { code: number; msg: string; data: T };

export async function adminRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  const body = (await res.json()) as R<T>;
  if (body.code === 401) {
    setAdminToken(null);
    if (!location.pathname.startsWith('/admin/login')) {
      location.href = '/admin/login';
    }
    throw new Error(body.msg || '请先登录');
  }
  if (body.code !== 200) throw new Error(body.msg || '请求失败');
  return body.data;
}

export function adminLogin(username: string, password: string) {
  return adminRequest<{ token: string }>('/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function adminGetInfo() {
  return adminRequest<{
    user: { userId: number; username: string; nickname: string; role: string };
    permissions: string[];
    roles: string[];
  }>('/getInfo');
}

export type RouterVo = {
  name?: string;
  path: string;
  hidden?: boolean;
  redirect?: string;
  component?: string;
  alwaysShow?: boolean;
  meta?: { title?: string; icon?: string };
  children?: RouterVo[];
};

export function adminGetRouters() {
  return adminRequest<RouterVo[]>('/getRouters');
}
