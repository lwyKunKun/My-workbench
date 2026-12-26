import { request } from '@/admin/pw-api/client'

// ---------- 物业费档案（wuyefei project_root） ----------

export interface FsEntry {
  name: string
  relPath: string
  dir: boolean
  size: number
  modifiedAt: number
}

export function listPropertyFees(dir = '') {
  return request<FsEntry[]>({
    url: '/life/property-fees/list',
    method: 'get',
    params: { dir },
  })
}

/** 取文件二进制（带登录态），返回 Blob 供预览/下载 */
export async function fetchPropertyFeeRaw(path: string): Promise<Blob> {
  const res = await fetch(
    `/life/property-fees/raw?path=${encodeURIComponent(path)}`,
    { headers: authHeaders() }
  )
  if (!res.ok) throw new Error(`读取文件失败(${res.status})`)
  return res.blob()
}

// ---------- 阅读书架（reading project_root） ----------

export interface Book {
  path: string
  title: string
  author: string
  status: string
  totalPage: number
  currentPage: number
  startDate: string
  cover: string
  percent: number
}

export interface BookshelfData {
  counts: { total: number; reading: number; want: number; done: number }
  groups: { reading: Book[]; want: Book[]; done: Book[]; other: Book[] }
}

export function listBooks() {
  return request<BookshelfData>({ url: '/life/reading/books', method: 'get' })
}

export function readBookContent(path: string) {
  return request<{ title: string; body: string }>({
    url: '/life/reading/content',
    method: 'get',
    params: { path },
  })
}

export function updateBookProgress(path: string, currentPage: number) {
  return request<Book>({
    url: '/life/reading/progress',
    method: 'put',
    data: { path, currentPage },
  })
}

// ---------- 个人 Wiki（llmwiki project_root + kb_space） ----------

export function listWiki(dir = '') {
  return request<FsEntry[]>({
    url: '/life/wiki/list',
    method: 'get',
    params: { dir },
  })
}

export async function fetchWikiRaw(path: string): Promise<Blob> {
  const res = await fetch(`/life/wiki/raw?path=${encodeURIComponent(path)}`, {
    headers: authHeaders(),
  })
  if (!res.ok) throw new Error(`读取文件失败(${res.status})`)
  return res.blob()
}

export interface WikiIngestResult {
  spaceId: number
  subdir: string
  ingested: number
  skipped: number
  failed: number
  errors: string[]
}

export function ingestWiki(subdir: 'wiki' | 'raw' | 'kb') {
  return request<WikiIngestResult>({
    url: '/life/wiki/ingest',
    method: 'post',
    data: { subdir },
  })
}

/** admin 登录态请求头（与 pw-api/client 一致取 token） */
function authHeaders(): Record<string, string> {
  const t = localStorage.getItem('wb_admin_token')
  return t ? { Authorization: `Bearer ${t}` } : {}
}
