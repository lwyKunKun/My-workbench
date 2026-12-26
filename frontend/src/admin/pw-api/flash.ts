import type {
  FlashMergeDraft,
  FlashNote,
  FlashNoteListParams,
  LinkPreviewData,
  NoteOption,
  NoteRef,
} from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

export function listFlashNotes(params: FlashNoteListParams = {}) {
  return requestTable<FlashNote>({
    url: '/flash/note/list',
    method: 'get',
    params,
  })
}

export function getFlashNote(id: number) {
  return request<FlashNote | null>({
    url: `/flash/note/${id}`,
    method: 'get',
  })
}

export function addFlashNote(data: Partial<FlashNote>) {
  return request<FlashNote>({ url: '/flash/note', method: 'post', data })
}

export function updateFlashNote(data: Partial<FlashNote>) {
  return request<FlashNote>({ url: '/flash/note', method: 'put', data })
}

export function pinFlashNote(id: number, pinned: '0' | '1') {
  return request<void>({
    url: `/flash/note/${id}/pin`,
    method: 'put',
    params: { pinned },
  })
}

export function convertFlashNote(id: number) {
  return request<FlashNote>({ url: `/flash/note/${id}/convert`, method: 'put' })
}

export function deleteFlashNotes(ids: number | number[] | string) {
  return request<void>({
    url: `/flash/note/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

/** AI 合并整理(调用 LLM,超时放宽) */
export function mergeFlashNotes(ids: number[]) {
  return request<FlashMergeDraft>({
    url: '/flash/note/merge',
    method: 'post',
    data: { ids },
    timeout: 120000,
  })
}

/** 单篇笔记 AI 整理(仅生成草稿,不落库;超时与合并整理对齐) */
export function organizeFlashNote(id: number) {
  return request<FlashMergeDraft>({
    url: `/flash/note/${id}/organize`,
    method: 'post',
    timeout: 120000,
  })
}

export function resyncFlashNote(id: number) {
  return request<void>({ url: `/flash/note/${id}/resync`, method: 'post' })
}

export function listFlashTags() {
  return request<string[]>({ url: '/flash/note/tags', method: 'get' })
}

/** 笔记标题搜索(默认仅 NOTE;双链/图谱关联/专栏共用) */
export function listFlashNoteOptions(
  params: { keyword?: string; limit?: number } = {}
) {
  return request<NoteOption[]>({
    url: '/flash/note/options',
    method: 'get',
    params,
  })
}

/** 批量解析双链目标的最新标题与存在状态(超过单次上限自动分片) */
export async function getFlashNoteRefs(ids: number[]) {
  const unique = [
    ...new Set(ids.filter((id) => Number.isInteger(id) && id > 0)),
  ]
  if (unique.length === 0) return [] as NoteRef[]
  const chunks: number[][] = []
  for (let i = 0; i < unique.length; i += 200) {
    chunks.push(unique.slice(i, i + 200))
  }
  const responses = await Promise.all(
    chunks.map((chunk) =>
      request<NoteRef[]>({
        url: '/flash/note/refs',
        method: 'get',
        params: { ids: chunk.join(',') },
      })
    )
  )
  return responses.flat()
}

/** 抓取网页标题/摘要(失败抛错,调用方降级为普通链接) */
export function previewLink(url: string) {
  return request<LinkPreviewData>({
    url: '/flash/note/link-preview',
    method: 'post',
    params: { url },
    timeout: 15000,
  })
}

/** 解析入库时抓取的链接预览 JSON */
export function parseFlashLinkPreviews(
  raw?: string
): Record<string, LinkPreviewData> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, LinkPreviewData>
    }
    return {}
  } catch {
    return {}
  }
}
