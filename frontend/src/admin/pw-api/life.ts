import { request } from '@/admin/pw-api/client'

// ---------- 物业费空文件夹（OSS 无真实目录概念，空目录落库登记；有文件的目录由对象键推导） ----------

/** 已登记的空文件夹相对路径（「物业费/」内，如 2027、2026/水费） */
export function listPropertyFeeDirs() {
  return request<string[]>({ url: '/life/property-fees/dirs', method: 'get' })
}

/** 新建空文件夹（幂等，已存在直接成功） */
export function createPropertyFeeDir(dir: string) {
  return request<void>({ url: '/life/property-fees/dirs', method: 'post', data: { dir } })
}

/** 删除空文件夹（目录内有文件时后端拒绝） */
export function deletePropertyFeeDir(dir: string) {
  return request<void>({ url: '/life/property-fees/dirs', method: 'delete', params: { dir } })
}

// ---------- 个人 Wiki（llmwiki project_root + kb_space） ----------

/** 项目目录条目（wiki 浏览用） */
export interface FsEntry {
  name: string
  relPath: string
  dir: boolean
  size: number
  modifiedAt: number
}

/** 多 Wiki 根（编译库实例） */
export interface WikiRoot {
  id?: number
  code: string
  name: string
  rootPath: string
  spaceName: string
  sortOrder?: number
  enabled?: string
  isDefault?: boolean
  remark?: string
  resolvedPath?: string
  pathExists?: boolean
  spaceId?: number | null
}

export function listWikiRoots() {
  return request<WikiRoot[]>({ url: '/life/wiki/roots', method: 'get' })
}

export function listWikiRootsAll() {
  return request<WikiRoot[]>({ url: '/life/wiki/roots/all', method: 'get' })
}

export function addWikiRoot(data: Partial<WikiRoot>) {
  return request<WikiRoot>({ url: '/life/wiki/roots', method: 'post', data })
}

export function updateWikiRoot(id: number, data: Partial<WikiRoot>) {
  return request<WikiRoot>({ url: `/life/wiki/roots/${id}`, method: 'put', data })
}

export function deleteWikiRoot(id: number) {
  return request<void>({ url: `/life/wiki/roots/${id}`, method: 'delete' })
}

export function listWiki(dir = '', rootCode?: string) {
  return request<FsEntry[]>({
    url: '/life/wiki/list',
    method: 'get',
    params: { dir, rootCode: rootCode || undefined },
  })
}

export async function fetchWikiRaw(path: string, rootCode?: string): Promise<Blob> {
  const q = new URLSearchParams({ path })
  if (rootCode) q.set('rootCode', rootCode)
  const res = await fetch(`/life/wiki/raw?${q}`, {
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

/** 知识健康：索引规模 + 最近同步摘要（Wiki 页健康条） */
export interface WikiHealth {
  spaceId: number
  completedDocs: number
  failedDocs: number
  totalChunks: number
  syncedAt?: string
  subdir?: string
  ingested?: string
  skipped?: string
  failed?: string
  removed?: string
}

export function wikiHealth(rootCode?: string) {
  return request<WikiHealth & { rootCode?: string; rootName?: string }>({
    url: '/life/wiki/health',
    method: 'get',
    params: { rootCode: rootCode || undefined },
  })
}

/** 黄金评测单条结果 */
export interface WikiEvalCase {
  question: string
  expectPaths: string[]
  hit: boolean
  firstHitRank: number
  hitDoc: string | null
  hits: { rank: number; fileName: string; snippet: string }[]
}

/** 黄金评测报告 */
export interface WikiEvalReport {
  caseCount: number
  hitCount: number
  hitRate: number
  avgFirstHitRank: number
  costMs: number
  cases: WikiEvalCase[]
}

/** 对「个人 Wiki」跑黄金评测集（固定问题回归） */
export function wikiEval(rootCode?: string) {
  return request<WikiEvalReport>({
    url: '/life/wiki/eval',
    method: 'post',
    data: rootCode ? { rootCode } : {},
  })
}

/** P2 对话沉淀草稿：写入 outputs/queries/YYYY-MM-DD-<slug>.md */
export function wikiDraft(data: { content: string; title?: string; rootCode?: string }) {
  return request<{ path: string; chars: number; rootCode?: string }>({
    url: '/life/wiki/draft',
    method: 'post',
    data,
  })
}

/** P2 闪念提升：闪念原文落进 raw/notes/YYYYMMDD-<slug>.md */
export function wikiPromoteFlash(flashId: number, rootCode?: string) {
  return request<{ path: string; flashId: number; rootCode?: string }>({
    url: '/life/wiki/promote-flash',
    method: 'post',
    data: { flashId, rootCode },
  })
}

export function ingestWiki(subdir: 'main' | 'wiki' | 'raw' | 'kb', rootCode?: string) {
  return request<WikiIngestResult & { rootCode?: string }>({
    url: '/life/wiki/ingest',
    method: 'post',
    data: { subdir, rootCode },
  })
}

/** admin 登录态请求头（与 pw-api/client 一致取 token） */
function authHeaders(): Record<string, string> {
  const t = localStorage.getItem('wb_admin_token')
  return t ? { Authorization: `Bearer ${t}` } : {}
}
