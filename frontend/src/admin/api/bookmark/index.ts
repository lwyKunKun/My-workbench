import { adminRequest, getAdminToken } from '../client'
import type {
  Bookmark,
  BookmarkAiSuggestResult,
  BookmarkBatchOrganizeResult,
  BookmarkCategory,
  BookmarkImportResult,
  BookmarkPreviewResult,
  BookmarkSaveParams,
} from './types'

export function listBookmarkCategories() {
  return adminRequest<BookmarkCategory[]>('/bookmark/categories')
}

export function createBookmarkCategory(name: string) {
  return adminRequest<BookmarkCategory>('/bookmark/categories', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function renameBookmarkCategory(id: number, name: string) {
  return adminRequest<BookmarkCategory>(`/bookmark/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })
}

export function deleteBookmarkCategory(id: number) {
  return adminRequest<{ movedToUncategorized: number }>(`/bookmark/categories/${id}`, {
    method: 'DELETE',
  })
}

export function listBookmarks() {
  return adminRequest<Bookmark[]>('/bookmark/list')
}

export function createBookmark(data: BookmarkSaveParams) {
  return adminRequest<Bookmark>('/bookmark', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateBookmark(id: number, data: BookmarkSaveParams) {
  return adminRequest<Bookmark>(`/bookmark/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function toggleBookmarkPin(id: number, pinned: boolean) {
  return adminRequest<Bookmark>(`/bookmark/${id}/pin`, {
    method: 'PUT',
    body: JSON.stringify({ pinned }),
  })
}

export function reportBookmarkOpen(id: number) {
  return adminRequest<Bookmark>(`/bookmark/${id}/open`, { method: 'POST' })
}

export function deleteBookmark(id: number) {
  return adminRequest<void>(`/bookmark/${id}`, { method: 'DELETE' })
}

export function previewBookmark(url: string) {
  return adminRequest<BookmarkPreviewResult>('/bookmark/preview', {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
}

/** AI 生成推荐分类、标签并翻译外文标题与简介（不写库） */
export function aiSuggestBookmark(data: { url: string; title?: string; description?: string }) {
  return adminRequest<BookmarkAiSuggestResult>('/bookmark/ai-suggest', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

/** AI 批量整理未分类/缺标签/外文未翻译的存量收藏 */
export function aiBatchOrganizeBookmarks(limit = 20) {
  return adminRequest<BookmarkBatchOrganizeResult>('/bookmark/ai-batch-organize', {
    method: 'POST',
    body: JSON.stringify({ limit }),
  })
}

/** 上传浏览器导出的书签 HTML（FormData 不能走写死 application/json 的 adminRequest） */
export async function importBookmarkHtml(file: File): Promise<BookmarkImportResult> {
  const form = new FormData()
  form.append('file', file)
  const headers = new Headers()
  const token = getAdminToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch('/bookmark/import-html', { method: 'POST', headers, body: form })
  const text = await res.text()
  let body: { code?: number; msg?: string; data?: BookmarkImportResult } = {}
  try {
    body = JSON.parse(text)
  } catch {
    // nginx 413 或网关非 JSON 响应
  }
  if (res.status === 401 || body.code === 401) {
    throw new Error(body.msg || '登录状态已失效，请重新登录')
  }
  if (!res.ok || body.code !== 200) {
    throw new Error(
      body.msg ||
        (res.status === 413 ? '文件超过大小限制（最大 5MB）' : `导入失败（HTTP ${res.status}）`)
    )
  }
  return body.data as BookmarkImportResult
}

export * from './types'
