import { request, requestTable } from '@/admin/pw-api/client'
import type { OssListParams, OssVo } from '@/admin/pw-api/types'

export function listOss(params: OssListParams) {
  return requestTable<OssVo>({ url: '/system/oss/list', method: 'get', params })
}

/** multipart 上传,字段名固定 file;dir 为可选对象子目录 */
export function uploadOss(file: File, dir?: string) {
  const form = new FormData()
  form.append('file', file)
  if (dir && dir.trim()) form.append('dir', dir.trim())
  return request<OssVo>({
    url: '/system/oss/upload',
    method: 'post',
    data: form,
  })
}

/** 获取下载链接(public-read 时即为公开 URL) */
export function downloadOss(ossId: number) {
  return request<string>({ url: `/system/oss/download/${ossId}`, method: 'get' })
}

export function deleteOss(ossIds: number | number[] | string) {
  return request<void>({
    url: `/system/oss/${Array.isArray(ossIds) ? ossIds.join(',') : ossIds}`,
    method: 'delete',
  })
}
