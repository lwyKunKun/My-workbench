import { request, requestTable } from '@/admin/pw-api/client'
import type { SysUser, UserListParams, UserVo } from '@/admin/pw-api/types'

export function listUser(params: UserListParams) {
  return requestTable<UserVo>({ url: '/system/user/list', method: 'get', params })
}

export function getUser(userId: number) {
  return request<UserVo>({ url: `/system/user/${userId}`, method: 'get' })
}

export function addUser(data: SysUser) {
  return request<void>({ url: '/system/user', method: 'post', data })
}

export function updateUser(data: SysUser) {
  return request<void>({ url: '/system/user', method: 'put', data })
}

export function deleteUser(userIds: number | number[] | string) {
  return request<void>({
    url: `/system/user/${Array.isArray(userIds) ? userIds.join(',') : userIds}`,
    method: 'delete',
  })
}

export function resetUserPwd(userId: number, password: string) {
  return request<void>({
    url: '/system/user/resetPwd',
    method: 'put',
    data: { userId, password },
  })
}

export function changeUserStatus(userId: number, status: '0' | '1') {
  return request<void>({
    url: '/system/user/changeStatus',
    method: 'put',
    data: { userId, status },
  })
}
