import type {
  PromptCategory,
  PromptCategoryListParams,
  PromptInfo,
  PromptListParams,
} from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 提示词分类 ----------

/** 全量分类列表(不分页,按 sort、id 排序) */
export function listPromptCategory(params?: PromptCategoryListParams) {
  return request<PromptCategory[]>({
    url: '/prompt/category/list',
    method: 'get',
    params,
  })
}

export function getPromptCategory(id: number) {
  return request<PromptCategory>({
    url: `/prompt/category/${id}`,
    method: 'get',
  })
}

export function addPromptCategory(data: PromptCategory) {
  return request<void>({ url: '/prompt/category', method: 'post', data })
}

export function updatePromptCategory(data: PromptCategory) {
  return request<void>({ url: '/prompt/category', method: 'put', data })
}

export function deletePromptCategory(ids: number | number[] | string) {
  return request<void>({
    url: `/prompt/category/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

// ---------- 提示词 ----------

export function listPrompt(params: PromptListParams) {
  return requestTable<PromptInfo>({
    url: '/prompt/info/list',
    method: 'get',
    params,
  })
}

/** 详情含 images/links,供编辑回显 */
export function getPrompt(id: number) {
  return request<PromptInfo>({ url: `/prompt/info/${id}`, method: 'get' })
}

export function addPrompt(data: PromptInfo) {
  return request<void>({ url: '/prompt/info', method: 'post', data })
}

export function updatePrompt(data: PromptInfo) {
  return request<void>({ url: '/prompt/info', method: 'put', data })
}

export function deletePrompt(ids: number | number[] | string) {
  return request<void>({
    url: `/prompt/info/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}
