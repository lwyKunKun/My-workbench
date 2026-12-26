import type { DevTemplate, DevTemplateListParams } from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 开发模板 ----------

export function listDevTemplate(params: DevTemplateListParams) {
  return requestTable<DevTemplate>({
    url: '/dev/template/list',
    method: 'get',
    params,
  })
}

export function getDevTemplate(id: number) {
  return request<DevTemplate>({ url: `/dev/template/${id}`, method: 'get' })
}

export function addDevTemplate(data: DevTemplate) {
  return request<void>({ url: '/dev/template', method: 'post', data })
}

export function updateDevTemplate(data: DevTemplate) {
  return request<void>({ url: '/dev/template', method: 'put', data })
}

export function deleteDevTemplate(ids: number | number[] | string) {
  return request<void>({
    url: `/dev/template/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}
