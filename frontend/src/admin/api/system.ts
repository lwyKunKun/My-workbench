import { adminRequest } from './client';
import { getAdminToken } from './client';

/** 分页表响应 */
export type TableData<T> = { total: number; rows: T[]; code: number; msg: string };

async function requestTable<T>(url: string, params?: Record<string, string | number | undefined>): Promise<TableData<T>> {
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

export type UserVo = {
  userId: number;
  userName: string;
  nickName: string;
  status: string;
  remark?: string;
  createTime?: string;
  admin?: boolean;
};

export type SysMenu = {
  menuId?: number;
  menuName: string;
  parentId?: number;
  orderNum?: number;
  path?: string;
  component?: string;
  query?: string;
  routeName?: string;
  isFrame?: number;
  isCache?: number;
  menuType: string; // M C F
  visible?: string;
  status?: string;
  perms?: string;
  icon?: string;
  children?: SysMenu[];
};

export type TreeSelect = { id: number; label: string; children?: TreeSelect[] };

export function listUser(params: { pageNum?: number; pageSize?: number; userName?: string; status?: string }) {
  return requestTable<UserVo>('/system/user/list', params);
}

export function addUser(data: { userName: string; nickName?: string; password: string; status?: string; remark?: string }) {
  return adminRequest<void>('/system/user', { method: 'POST', body: JSON.stringify(data) });
}

export function updateUser(data: { userId: number; nickName?: string; status?: string; remark?: string }) {
  return adminRequest<void>('/system/user', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteUser(ids: number[]) {
  return adminRequest<void>(`/system/user/${ids.join(',')}`, { method: 'DELETE' });
}

export function resetUserPwd(userId: number, password: string) {
  return adminRequest<void>('/system/user/resetPwd', {
    method: 'PUT',
    body: JSON.stringify({ userId, password }),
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

/* ---- 字典 ---- */
export type DictType = {
  id?: number; dictName: string; dictType: string; sort?: number; status?: string; remark?: string;
};
export type DictData = {
  id?: number; dictType: string; dictLabel: string; dictValue: string; sort?: number; status?: string; remark?: string;
};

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
export type NoticeVo = {
  noticeId?: number; noticeTitle: string; noticeType?: string; noticeContent?: string;
  status?: string; createBy?: string; createTime?: string; remark?: string;
};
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
export type OperLogVo = {
  operId: number; title?: string; businessType?: string; method?: string; requestMethod?: string;
  operName?: string; operUrl?: string; operIp?: string; operParam?: string; status?: string;
  errorMsg?: string; costTime?: number; operTime?: string;
};
export type LoginLogVo = {
  infoId: number; userName?: string; ipaddr?: string; browser?: string; os?: string;
  status?: string; msg?: string; loginTime?: string;
};
export function listOperLog(params: { pageNum?: number; pageSize?: number; title?: string; operName?: string; status?: string }) {
  return requestTable<OperLogVo>('/monitor/operlog/list', params as Record<string, string | number | undefined>);
}
export function deleteOperLog(ids: number[]) {
  return adminRequest<void>(`/monitor/operlog/${ids.join(',')}`, { method: 'DELETE' });
}
export function cleanOperLog() {
  return adminRequest<void>('/monitor/operlog/clean', { method: 'DELETE' });
}
export function listLoginLog(params: { pageNum?: number; pageSize?: number; userName?: string; status?: string }) {
  return requestTable<LoginLogVo>('/monitor/logininfor/list', params as Record<string, string | number | undefined>);
}
export function deleteLoginLog(ids: number[]) {
  return adminRequest<void>(`/monitor/logininfor/${ids.join(',')}`, { method: 'DELETE' });
}
export function cleanLoginLog() {
  return adminRequest<void>('/monitor/logininfor/clean', { method: 'DELETE' });
}

/* ---- 对象存储 / 文件 ---- */
export type StorageConfig = {
  storageId?: number;
  storageName: string;
  provider?: string;
  endpoint?: string;
  region?: string;
  bucketName?: string;
  publicRead?: boolean;
  pathStyle?: boolean;
  publicBaseUrl?: string;
  objectPrefix?: string;
  accessKey?: string;
  secretKey?: string;
  isActive?: boolean;
  hasSecret?: boolean;
  localPath?: string;
  remark?: string;
};
export type OssVo = {
  ossId: number;
  fileName?: string;
  originalName?: string;
  fileSuffix?: string;
  url?: string;
  bucket?: string;
  size?: number;
  contentType?: string;
  storageName?: string;
  createBy?: string;
  createTime?: string;
};

export function listStorage() {
  return adminRequest<StorageConfig[]>('/system/storage/list');
}
export function getActiveStorage() {
  return adminRequest<Record<string, unknown>>('/system/storage/active');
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
  return adminRequest<{ ok?: boolean; message?: string; path?: string }>(`/system/storage/${id}/test`, { method: 'POST' });
}

export function listOss(params: { pageNum?: number; pageSize?: number; originalName?: string }) {
  return requestTable<OssVo>('/system/oss/list', params as Record<string, string | number | undefined>);
}
export async function uploadOss(file: File) {
  const form = new FormData();
  form.append('file', file);
  const headers = new Headers();
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch('/system/oss/upload', { method: 'POST', headers, body: form });
  const body = await res.json();
  if (body.code !== 200) throw new Error(body.msg || '上传失败');
  return body.data as OssVo;
}
export function downloadOssUrl(ossId: number) {
  return adminRequest<string>(`/system/oss/download/${ossId}`);
}
export function deleteOss(ids: number[]) {
  return adminRequest<void>(`/system/oss/${ids.join(',')}`, { method: 'DELETE' });
}
