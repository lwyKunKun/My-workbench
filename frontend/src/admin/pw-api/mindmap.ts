import type { MindMap, MindMapListParams } from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

export function listMindMaps(params: MindMapListParams = {}) {
  return requestTable<MindMap>({
    url: '/mindmap/list',
    method: 'get',
    params,
  })
}

export function getMindMap(id: number) {
  return request<MindMap>({ url: `/mindmap/${id}`, method: 'get' })
}

export function addMindMap(data: Partial<MindMap>) {
  return request<MindMap>({ url: '/mindmap', method: 'post', data })
}

export function updateMindMap(data: Partial<MindMap>, forceSync = false) {
  return request<MindMap>({
    url: '/mindmap',
    method: 'put',
    params: forceSync ? { forceSync: true } : undefined,
    data,
  })
}

export function autoSaveMindMap(data: Partial<MindMap>) {
  return request<MindMap>({
    url: '/mindmap/autosave',
    method: data.id == null ? 'post' : 'put',
    data,
  })
}

export function deleteMindMaps(ids: number | number[] | string) {
  return request<void>({
    url: `/mindmap/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

export function resyncMindMap(id: number) {
  return request<void>({ url: `/mindmap/${id}/resync`, method: 'post' })
}
