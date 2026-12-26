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

/** 个人中心：改自己昵称 */
export function updateProfileNickname(nickName: string) {
  return request<void>({
    url: '/system/profile',
    method: 'put',
    data: { nickName },
  })
}

/** 个人中心：改自己密码（后台与场景两侧同步生效） */
export function updateProfilePassword(oldPassword: string, newPassword: string) {
  return request<void>({
    url: '/system/profile/password',
    method: 'put',
    data: { oldPassword, newPassword },
  })
}
