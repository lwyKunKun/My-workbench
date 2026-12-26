import type {
  KbChatHistory,
  KbCitation,
  KbChunk,
  KbDocument,
  KbDocumentListParams,
  KbEvalReport,
  KbIngestQueueStatus,
  KbSpace,
  KbSpaceListParams,
  KbUploadResult,
} from '@/admin/pw-api/types'
import { useAuthStore } from '@/admin/compat/auth-store'
import { ApiError, request, requestTable } from '@/admin/pw-api/client'

// ---------- 空间 ----------

export function listKbSpaces(params: KbSpaceListParams = {}) {
  return requestTable<KbSpace>({
    url: '/kb/space/list',
    method: 'get',
    params,
  })
}

export function getKbSpace(id: number) {
  return request<KbSpace>({ url: `/kb/space/${id}`, method: 'get' })
}

export function addKbSpace(data: KbSpace) {
  return request<void>({ url: '/kb/space', method: 'post', data })
}

export function updateKbSpace(data: KbSpace) {
  return request<void>({ url: '/kb/space', method: 'put', data })
}

export function deleteKbSpaces(ids: number | number[] | string) {
  return request<void>({
    url: `/kb/space/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

export function rebuildKbSpace(id: number) {
  return request<void>({ url: `/kb/space/${id}/rebuild`, method: 'post' })
}

// ---------- 文档 ----------

export function listKbDocuments(params: KbDocumentListParams) {
  return requestTable<KbDocument>({
    url: '/kb/document/list',
    method: 'get',
    params,
  })
}

export function getKbDocument(id: number) {
  return request<KbDocument>({ url: `/kb/document/${id}`, method: 'get' })
}

/**
 * 上传文档(后端统一落 OSS + SHA-256 查重,返回 ACCEPTED / DUPLICATE / NAME_CONFLICT)
 * 覆盖/强制重灌由调用方根据返回结果二次确认后重调。
 */
export function uploadKbDocument(
  spaceId: number,
  file: File,
  options: { overwrite?: boolean; force?: boolean } = {}
) {
  const form = new FormData()
  form.append('spaceId', String(spaceId))
  form.append('file', file)
  return request<KbUploadResult>({
    url: '/kb/document/upload',
    method: 'post',
    data: form,
    params: {
      overwrite: options.overwrite ?? false,
      force: options.force ?? false,
    },
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}

export function deleteKbDocuments(ids: number | number[] | string) {
  return request<void>({
    url: `/kb/document/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

export function retryKbDocument(id: number) {
  return request<void>({ url: `/kb/document/${id}/retry`, method: 'post' })
}

/** 摄取队列观测:各状态文档计数 + 进程内正在执行数 */
export function getIngestQueueStatus() {
  return request<KbIngestQueueStatus>({
    url: '/kb/document/queue-status',
    method: 'get',
  })
}

/** 文档切片预览(按 chunk_no 数值序) */
export function getKbDocumentChunks(id: number) {
  return request<KbChunk[]>({ url: `/kb/document/${id}/chunks`, method: 'get' })
}

/** 检索评测:对指定空间跑一遍评测集(同步,几秒级) */
export function runKbEval(spaceId: number) {
  return request<KbEvalReport>({
    url: '/kb/eval/run',
    method: 'post',
    params: { spaceId },
    timeout: 120000,
  })
}

// ---------- 流式问答(SSE) ----------

export interface KbChatStreamCallbacks {
  onCitations?: (citations: KbCitation[]) => void
  onDelta?: (content: string) => void
  onDone?: (refused: boolean) => void
  onError?: (message: string) => void
}

interface KbChatStreamParams {
  spaceId: number
  question: string
  history: KbChatHistory[]
  /** 本次问答临时选择的对话模型;为空走功能默认模型 */
  modelId?: number
  /** 是否开启联网搜索(需当前模型支持 Tool Calling) */
  enableWebSearch?: boolean
  signal?: AbortSignal
}

/**
 * 用 fetch 读取 SSE(原生 EventSource 无法带 Authorization 头)。
 * 事件协议: citations / delta / done / error,data 均为 JSON。
 */
export async function streamKbChat(
  params: KbChatStreamParams,
  callbacks: KbChatStreamCallbacks
): Promise<void> {
  const token = useAuthStore.getState().auth.token
  const resp = await fetch('/kb/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      spaceId: params.spaceId,
      question: params.question,
      history: params.history,
      ...(params.modelId != null ? { modelId: params.modelId } : {}),
      enableWebSearch: params.enableWebSearch === true,
    }),
    signal: params.signal,
  })

  const contentType = resp.headers.get('content-type') ?? ''
  if (!contentType.includes('text/event-stream')) {
    // 鉴权/参数校验失败时后端返回普通 JSON
    const body = await resp.json().catch(() => null)
    const code = body?.code ?? resp.status
    const message = body?.msg || `请求失败(${resp.status})`
    if (code === 401) {
      useAuthStore.getState().auth.reset()
      const current = window.location.pathname + window.location.search
      window.location.replace(
        `/admin/login?redirect=${encodeURIComponent(current)}`
      )
    }
    throw new ApiError(message, code)
  }
  if (!resp.body) {
    throw new ApiError('当前浏览器不支持流式响应')
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        if (block.trim()) dispatchSseBlock(block, callbacks)
        boundary = buffer.indexOf('\n\n')
      }
    }
    if (buffer.trim()) dispatchSseBlock(buffer, callbacks)
  } finally {
    reader.releaseLock()
  }
}

function dispatchSseBlock(
  block: string,
  callbacks: KbChatStreamCallbacks
): void {
  let event = 'message'
  const dataLines: string[] = []
  for (const rawLine of block.split('\n')) {
    const line = rawLine.replace(/\r$/, '')
    if (line.startsWith('event:')) {
      event = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }
  if (dataLines.length === 0) return

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>
  } catch {
    return
  }

  switch (event) {
    case 'citations':
      callbacks.onCitations?.(
        Array.isArray(payload.citations)
          ? (payload.citations as KbCitation[])
          : []
      )
      break
    case 'delta':
      callbacks.onDelta?.(
        typeof payload.content === 'string' ? payload.content : ''
      )
      break
    case 'done':
      callbacks.onDone?.(Boolean(payload.refused))
      break
    case 'error':
      callbacks.onError?.(
        typeof payload.message === 'string' ? payload.message : '回答生成失败'
      )
      break
    default:
      break
  }
}
