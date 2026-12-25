import type { TableData, UserVo, SysMenu, TreeSelect, MenuSortItem, DictType, DictData, NoticeVo, OperLogVo, LoginLogVo, StorageConfig, StorageActiveInfo, StorageTestResult, OssVo, JobVo, JobLogVo } from './types';
import { adminRequest } from '../client';
import { getAdminToken } from '../client';

/** 分页表响应 */

export async function requestTable<T>(url: string, params?: Record<string, string | number | undefined>): Promise<TableData<T>> {
  const q = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '') q.set(k, String(v));
    });
  }
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${url}?${q}`, { headers });
  const body = (await res.json()) as TableData<T>;
  if (body.code === 401) {
    location.href = '/admin/login';
    throw new Error(body.msg || '请先登录');
  }
  if (body.code !== 200) throw new Error(body.msg || '请求失败');
  return body;
}




export function listUser(params: { pageNum?: number; pageSize?: number; userName?: string; status?: string }) {
  return requestTable<UserVo>('/system/user/list', params);
}

export function addUser(data: {
  userName: string;
  nickName?: string;
  phonenumber: string;
  password?: string;
  status?: string;
  remark?: string;
}) {
  return adminRequest<void>('/system/user', { method: 'POST', body: JSON.stringify(data) });
}

export function updateUser(data: {
  userId: number;
  nickName?: string;
  phonenumber?: string;
  status?: string;
  remark?: string;
}) {
  return adminRequest<void>('/system/user', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteUser(ids: number[]) {
  return adminRequest<void>(`/system/user/${ids.join(',')}`, { method: 'DELETE' });
}

/** 重置密码：不传 password 则重置为手机号后 6 位，返回 newPassword */
export function resetUserPwd(userId: number, password?: string) {
  return adminRequest<{ newPassword: string }>('/system/user/resetPwd', {
    method: 'PUT',
    body: JSON.stringify(password ? { userId, password } : { userId }),
  });
}

export function changeUserStatus(userId: number, status: '0' | '1') {
  return adminRequest<void>('/system/user/changeStatus', {
    method: 'PUT',
    body: JSON.stringify({ userId, status }),
  });
}

export function listMenu(params?: { menuName?: string; status?: string }) {
  return adminRequest<SysMenu[]>('/system/menu/list' + (params
    ? '?' + new URLSearchParams(
        Object.entries(params).filter(([, v]) => v).map(([k, v]) => [k, String(v)])
      ).toString()
    : ''));
}

export function menuTreeselect() {
  return adminRequest<TreeSelect[]>('/system/menu/treeselect');
}

export function addMenu(data: SysMenu) {
  return adminRequest<void>('/system/menu', { method: 'POST', body: JSON.stringify(data) });
}

export function updateMenu(data: SysMenu) {
  return adminRequest<void>('/system/menu', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteMenu(menuId: number) {
  return adminRequest<void>(`/system/menu/${menuId}`, { method: 'DELETE' });
}

/** 拖拽排序：同级菜单批量写 orderNum（可选 parentId） */

export function sortMenus(items: MenuSortItem[]) {
  return adminRequest<void>('/system/menu/sort', {
    method: 'PUT',
    body: JSON.stringify(items),
  });
}

/* ---- 字典 ---- */

export function listDictTypePage(params?: {
  dictName?: string; status?: string; pageNum?: number; pageSize?: number;
}) {
  return requestTable<DictType>('/system/dict/type/page', params);
}

export function listDictType(params?: { dictName?: string; status?: string }) {
  const q = new URLSearchParams();
  if (params?.dictName) q.set('dictName', params.dictName);
  if (params?.status) q.set('status', params.status);
  const s = q.toString();
  return adminRequest<DictType[]>('/system/dict/type/list' + (s ? '?' + s : ''));
}
export function addDictType(data: DictType) {
  return adminRequest<void>('/system/dict/type', { method: 'POST', body: JSON.stringify(data) });
}
export function updateDictType(data: DictType) {
  return adminRequest<void>('/system/dict/type', { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteDictType(ids: number[]) {
  return adminRequest<void>(`/system/dict/type/${ids.join(',')}`, { method: 'DELETE' });
}
export function listDictData(dictType: string) {
  return adminRequest<DictData[]>(`/system/dict/data/type/${encodeURIComponent(dictType)}`);
}
export function addDictData(data: DictData) {
  return adminRequest<void>('/system/dict/data', { method: 'POST', body: JSON.stringify(data) });
}
export function updateDictData(data: DictData) {
  return adminRequest<void>('/system/dict/data', { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteDictData(ids: number[]) {
  return adminRequest<void>(`/system/dict/data/${ids.join(',')}`, { method: 'DELETE' });
}

/* ---- 通知 ---- */
export function listNotice(params: { pageNum?: number; pageSize?: number; noticeTitle?: string; noticeType?: string; status?: string }) {
  return requestTable<NoticeVo>('/system/notice/list', params as Record<string, string | number | undefined>);
}
export function addNotice(data: NoticeVo) {
  return adminRequest<void>('/system/notice', { method: 'POST', body: JSON.stringify(data) });
}
export function updateNotice(data: NoticeVo) {
  return adminRequest<void>('/system/notice', { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteNotice(ids: number[]) {
  return adminRequest<void>(`/system/notice/${ids.join(',')}`, { method: 'DELETE' });
}

/* ---- 日志 ---- */
export function listOperLog(params: { pageNum?: number; pageSize?: number; title?: string; operName?: string; status?: string }) {
  return requestTable<OperLogVo>('/monitor/operlog/list', params as Record<string, string | number | undefined>);
}
export function deleteOperLog(ids: number[]) {
  return adminRequest<void>(`/monitor/operlog/${ids.join(',')}`, { method: 'DELETE' });
}
export function cleanOperLog() {
  return adminRequest<string>('/monitor/operlog/clean', { method: 'DELETE' });
}
export function listLoginLog(params: { pageNum?: number; pageSize?: number; userName?: string; status?: string }) {
  return requestTable<LoginLogVo>('/monitor/logininfor/list', params as Record<string, string | number | undefined>);
}
export function deleteLoginLog(ids: number[]) {
  return adminRequest<void>(`/monitor/logininfor/${ids.join(',')}`, { method: 'DELETE' });
}
export function cleanLoginLog() {
  return adminRequest<string>('/monitor/logininfor/clean', { method: 'DELETE' });
}

/* ---- 对象存储 / 文件 ---- */

export function listStorage() {
  return adminRequest<StorageConfig[]>('/system/storage/list');
}
export function getActiveStorage() {
  return adminRequest<StorageActiveInfo>('/system/storage/active');
}
export function addStorage(data: StorageConfig) {
  return adminRequest<void>('/system/storage', { method: 'POST', body: JSON.stringify(data) });
}
export function updateStorage(data: StorageConfig) {
  return adminRequest<void>('/system/storage', { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteStorage(id: number) {
  return adminRequest<void>(`/system/storage/${id}`, { method: 'DELETE' });
}
export function activateStorage(id: number) {
  return adminRequest<void>(`/system/storage/${id}/active`, { method: 'PUT' });
}
export function testStorage(id: number) {
  return adminRequest<StorageTestResult>(`/system/storage/${id}/test`, { method: 'POST' });
}
/** 测试弹窗中未保存的配置（secretKey 留空时后端回填已存密钥） */
export function testStorageConfig(data: StorageConfig) {
  return adminRequest<StorageTestResult>('/system/storage/test-config', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function listOss(params: {
  pageNum?: number; pageSize?: number; originalName?: string; fileSuffix?: string; storageName?: string;
}) {
  return requestTable<OssVo>('/system/oss/list', params as Record<string, string | number | undefined>);
}
export async function uploadOss(file: File, dir?: string): Promise<OssVo> {
  const form = new FormData();
  form.append('file', file);
  if (dir && dir.trim()) form.append('dir', dir.trim());
  const headers = new Headers();
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch('/system/oss/upload', { method: 'POST', headers, body: form });
  const text = await res.text();
  let body: { code?: number; msg?: string; data?: OssVo } = {};
  try { body = JSON.parse(text); } catch { /* nginx 413 等非 JSON 响应 */ }
  if (!res.ok || body.code !== 200) {
    const msg = body.msg || (res.status === 413 ? '文件超过大小限制（单文件最大 50MB）' : `上传失败（HTTP ${res.status}）`);
    throw new Error(msg);
  }
  return body.data as OssVo;
}
export function downloadOssUrl(ossId: number) {
  return adminRequest<string>(`/system/oss/download/${ossId}`);
}
/** 带后台 Bearer 读取文件流（用于在线预览与本地文件下载，避开跨域与登录态问题） */
export async function fetchOssRaw(ossId: number): Promise<Blob> {
  const headers = new Headers();
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`/system/oss/raw/${ossId}`, { headers });
  if (!res.ok) {
    let msg = `读取失败（HTTP ${res.status}）`;
    try {
      const j = await res.json();
      if (j.msg) msg = j.msg;
    } catch { /* 非 JSON 错误 */ }
    throw new Error(msg);
  }
  return res.blob();
}
export function deleteOss(ids: number[]) {
  return adminRequest<void>(`/system/oss/${ids.join(',')}`, { method: 'DELETE' });
}

/* ---- 监控 / 定时任务 ---- */
export function monitorServer() {
  return adminRequest<Record<string, any>>('/monitor/server');
}
export function monitorCache() {
  return adminRequest<{ info: Record<string, string>; dbSize: number }>('/monitor/cache');
}
export function monitorCacheNames() {
  return adminRequest<Record<string, string>>('/monitor/cache/getNames');
}
export function monitorCacheKeys(prefix: string) {
  const p = encodeURIComponent(prefix || ' ');
  return adminRequest<string[]>(`/monitor/cache/getKeys/${p}`);
}
export function monitorCacheValue(key: string) {
  return adminRequest<unknown>(`/monitor/cache/getValue?key=${encodeURIComponent(key)}`);
}
export function monitorCacheClear(key: string) {
  return adminRequest<void>(`/monitor/cache/clear?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
}
export function monitorDb() {
  return adminRequest<Record<string, any>>('/monitor/db');
}

export function listJob(params: { pageNum?: number; pageSize?: number; jobName?: string; status?: string }) {
  return requestTable<JobVo>('/monitor/job/list', params as any);
}
export function addJob(data: JobVo) {
  return adminRequest<void>('/monitor/job', { method: 'POST', body: JSON.stringify(data) });
}
export function updateJob(data: JobVo) {
  return adminRequest<void>('/monitor/job', { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteJob(ids: number[]) {
  return adminRequest<void>(`/monitor/job/${ids.join(',')}`, { method: 'DELETE' });
}
export function changeJobStatus(jobId: number, status: '0' | '1') {
  return adminRequest<void>('/monitor/job/changeStatus', { method: 'PUT', body: JSON.stringify({ jobId, status }) });
}
export function runJob(jobId: number) {
  return adminRequest<void>('/monitor/job/run', { method: 'PUT', body: JSON.stringify({ jobId }) });
}
export function listJobLog(params: { pageNum?: number; pageSize?: number; jobName?: string; status?: string }) {
  return requestTable<JobLogVo>('/monitor/job/log/list', params as any);
}
export function deleteJobLog(ids: number[]) {
  return adminRequest<void>(`/monitor/job/log/${ids.join(',')}`, { method: 'DELETE' });
}
export function cleanJobLog() {
  return adminRequest<void>('/monitor/job/log/clean', { method: 'DELETE' });
}

export * from './types';
