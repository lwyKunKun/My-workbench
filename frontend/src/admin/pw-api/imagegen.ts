import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 类型 ----------

export type ImageTaskStatus = 'pending' | 'processing' | 'success' | 'failed'

/** 生成任务(一图一行) */
export interface ImageTask {
  id: number
  userId: number
  batchNo: string
  modelConfigId: number
  providerCode: string
  modelKey: string
  prompt: string
  referenceOssKey?: string
  size?: string
  status: ImageTaskStatus
  ossUrl?: string
  ossKey?: string
  remoteUrl?: string
  errorMsg?: string
  elapsedMs?: number
  createTime?: string
  updateTime?: string
}

export interface ImageGenerateParams {
  modelId?: number
  prompt: string
  size?: string
  count?: number
  /** 参考图本站 OSS 对象键(uploadOss 返回的 fileName) */
  referenceOssKey?: string
}

// ---------- 生成任务(工作台) ----------

/** 提交生成(异步:返回 pending 任务,前端轮询任务列表) */
export function generateImages(data: ImageGenerateParams) {
  return request<ImageTask[]>({
    url: '/image/task/generate',
    method: 'post',
    data,
  })
}

export function listImageTasks(
  params: {
    pageNum?: number
    pageSize?: number
    status?: string
    /** 按批次号精确查询(工作台当次批次) */
    batchNo?: string
    /** 提示词模糊搜索(画廊搜索) */
    prompt?: string
    /** 类型筛选(true 仅图生图 / false 仅文生图) */
    hasReference?: boolean
    providerCode?: string
    keyword?: string
  } = {}
) {
  return requestTable<ImageTask>({ url: '/image/task/list', method: 'get', params })
}

export function deleteImageTasks(ids: number | number[] | string) {
  return request<void>({
    url: `/image/task/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

/** 供应商标识 → 展示名 */
export const IMAGE_PROVIDER_NAMES: Record<string, string> = {
  zhipu: '智谱',
  volc: '火山方舟',
  minimax: 'MiniMax',
  openrouter: 'OpenRouter',
}
