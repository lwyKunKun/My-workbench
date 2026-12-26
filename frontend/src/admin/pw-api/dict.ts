import type {
  SysDictData,
  SysDictDataListParams,
  SysDictType,
  SysDictTypeListParams,
} from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 字典类型 ----------

/** 全量字典类型(不分页,供左侧面板/选择器使用) */
export function listDictTypeOptions(params?: { dictName?: string; status?: string }) {
  return request<SysDictType[]>({
    url: '/system/dict/type/optionselect',
    method: 'get',
    params,
  })
}

export function listDictType(params: SysDictTypeListParams) {
  return requestTable<SysDictType>({
    url: '/system/dict/type/list',
    method: 'get',
    params,
  })
}

export function getDictType(id: number) {
  return request<SysDictType>({
    url: `/system/dict/type/${id}`,
    method: 'get',
  })
}

export function addDictType(data: SysDictType) {
  return request<void>({ url: '/system/dict/type', method: 'post', data })
}

export function updateDictType(data: SysDictType) {
  return request<void>({ url: '/system/dict/type', method: 'put', data })
}

export function deleteDictType(ids: number | number[] | string) {
  return request<void>({
    url: `/system/dict/type/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

// ---------- 字典数据 ----------

export function listDictData(params: SysDictDataListParams) {
  return requestTable<SysDictData>({
    url: '/system/dict/data/list',
    method: 'get',
    params,
  })
}

export function getDictData(id: number) {
  return request<SysDictData>({
    url: `/system/dict/data/${id}`,
    method: 'get',
  })
}

export function addDictData(data: SysDictData) {
  return request<void>({ url: '/system/dict/data', method: 'post', data })
}

export function updateDictData(data: SysDictData) {
  return request<void>({ url: '/system/dict/data', method: 'put', data })
}

export function deleteDictData(ids: number | number[] | string) {
  return request<void>({
    url: `/system/dict/data/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

/** 按类型查询启用字典数据(供各页面下拉复用) */
export function listEnabledDictData(dictType: string) {
  return request<SysDictData[]>({
    url: `/system/dict/data/type/${dictType}`,
    method: 'get',
  })
}
