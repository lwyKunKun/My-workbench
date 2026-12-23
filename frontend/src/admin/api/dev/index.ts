import type { DevTemplate, DevResource } from './types';
import { adminRequest } from '../client';
import { requestTable } from '../system';

/** 开发模板（AGENTS.md 等 md 文档） */

/** 工具收藏（Skill/Plugin/MCP 服务器） */

// ---------- 模板库 ----------

export function listDevTemplate(params?: {
  title?: string;
  status?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<DevTemplate>('/dev/template/list', params);
}

export function addDevTemplate(data: DevTemplate) {
  return adminRequest<void>('/dev/template', { method: 'POST', body: JSON.stringify(data) });
}

export function updateDevTemplate(data: DevTemplate) {
  return adminRequest<void>('/dev/template', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteDevTemplate(ids: number[]) {
  return adminRequest<void>(`/dev/template/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 工具收藏 ----------

export function listDevResource(params?: {
  name?: string;
  resourceType?: string;
  status?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<DevResource>('/dev/resource/list', params);
}

export function addDevResource(data: DevResource) {
  return adminRequest<void>('/dev/resource', { method: 'POST', body: JSON.stringify(data) });
}

export function updateDevResource(data: DevResource) {
  return adminRequest<void>('/dev/resource', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteDevResource(ids: number[]) {
  return adminRequest<void>(`/dev/resource/${ids.join(',')}`, { method: 'DELETE' });
}

export * from './types';
