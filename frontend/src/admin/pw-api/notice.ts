import { request, requestTable } from '@/admin/pw-api/client'
import type { NoticeListParams, SysNotice } from '@/admin/pw-api/types'

export function listNotice(params: NoticeListParams) {
  return requestTable<SysNotice>({
    url: '/system/notice/list',
    method: 'get',
    params,
  })
}

export function getNotice(noticeId: number) {
  return request<SysNotice>({ url: `/system/notice/${noticeId}`, method: 'get' })
}

export function addNotice(data: SysNotice) {
  return request<void>({ url: '/system/notice', method: 'post', data })
}

export function updateNotice(data: SysNotice) {
  return request<void>({ url: '/system/notice', method: 'put', data })
}

export function deleteNotice(noticeIds: number | number[] | string) {
  return request<void>({
    url: `/system/notice/${
      Array.isArray(noticeIds) ? noticeIds.join(',') : noticeIds
    }`,
    method: 'delete',
  })
}
