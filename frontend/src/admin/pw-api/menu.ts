import { request } from '@/admin/pw-api/client'
import type { SysMenu, TreeSelect } from '@/admin/pw-api/types'

/** 菜单扁平列表(可选按 menuName/status 过滤) */
export function listMenu(params?: { menuName?: string; status?: string }) {
  return request<SysMenu[]>({ url: '/system/menu/list', method: 'get', params })
}

export function getMenu(menuId: number) {
  return request<SysMenu>({ url: `/system/menu/${menuId}`, method: 'get' })
}

/** 下拉树(新增/编辑时选父菜单) */
export function menuTreeselect() {
  return request<TreeSelect[]>({
    url: '/system/menu/treeselect',
    method: 'get',
  })
}

export function addMenu(data: SysMenu) {
  return request<void>({ url: '/system/menu', method: 'post', data })
}

export function updateMenu(data: SysMenu) {
  return request<void>({ url: '/system/menu', method: 'put', data })
}

export function deleteMenu(menuId: number) {
  return request<void>({ url: `/system/menu/${menuId}`, method: 'delete' })
}
