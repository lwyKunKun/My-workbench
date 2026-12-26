import type { DevResource, DevResourceListParams } from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 工具收藏 ----------

export function listDevResource(params: DevResourceListParams) {
  return requestTable<DevResource>({
    url: '/dev/resource/list',
    method: 'get',
    params,
  })
}

export function getDevResource(id: number) {
  return request<DevResource>({ url: `/dev/resource/${id}`, method: 'get' })
}

export function addDevResource(data: DevResource) {
  return request<void>({ url: '/dev/resource', method: 'post', data })
}

export function updateDevResource(data: DevResource) {
  return request<void>({ url: '/dev/resource', method: 'put', data })
}

export function deleteDevResource(ids: number | number[] | string) {
  return request<void>({
    url: `/dev/resource/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}
