import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 类型 ----------

export type AiModelType = 'chat' | 'image' | 'rerank'

/** 按模型类型校验的能力参数(对话与绘画字段互斥) */
export interface AiModelSpec {
  temperature?: number | null
  maxTokens?: number | null
  /** 模型默认思考力度(low/medium/high/xhigh/max),留空跟随模型厂商默认 */
  reasoningEffort?: string | null
  sizes?: string
  defaultSize?: string
  maxCount?: number
  supportReference?: string
}

/**
 * 思考力度档位（协议固定枚举，后端按此做参数映射，不放入 sys_dict 字典以免被改乱 value）。
 * default 仅作前端哨兵值，保存时转为 null 落库。
 */
export interface ReasoningEffortOption {
  value: string
  label: string
  english: string
  description: string
}

export const REASONING_EFFORT_OPTIONS: ReasoningEffortOption[] = [
  {
    value: 'default',
    label: '默认',
    english: '跟随模型',
    description: '跟随模型厂商默认思考力度（Kimi 默认为 high）',
  },
  {
    value: 'low',
    label: '低',
    english: 'low',
    description: '思考短、响应快、省 token，适合短评、改写、分类抽取',
  },
  {
    value: 'medium',
    label: '中',
    english: 'medium',
    description: '兼顾速度与推理深度，适合日常问答与资料整理',
  },
  {
    value: 'high',
    label: '高',
    english: 'high',
    description: '充分推理，适合复杂分析、方案规划与长文写作',
  },
  {
    value: 'xhigh',
    label: '极高',
    english: 'xhigh',
    description: '更深推理链，耗时与 token 消耗明显增加',
  },
  {
    value: 'max',
    label: '最大',
    english: 'max',
    description: '拉满推理强度，最慢最耗 token，留给最复杂的难题',
  },
]

/** 功能模型下拉完整文案（在模型默认档位之外额外支持关闭思考 none） */
export const REASONING_EFFORT_LABELS: Record<string, string> = {
  default: '默认（跟随模型）',
  low: '低（low）· 短评推荐',
  medium: '中（medium）',
  high: '高（high）· 深度推理',
  xhigh: '极高（xhigh）',
  max: '最大（max）· 最深推理',
  none: '关闭思考（none）',
}

export function reasoningEffortShortLabel(value?: string | null): string {
  return (
    REASONING_EFFORT_OPTIONS.find((o) => o.value === value)?.label ??
    (value === 'none' ? '关闭' : '默认')
  )
}

export interface AiProvider {
  id: number
  code: string
  displayName: string
  protocol: string
  protocolLabel: string
  modelType: string
  /** 运行时生效的 base URL(迁移供应商留空时取原 Nacos 地址) */
  baseUrl: string
  /** Nacos 密钥属性路径(不含密钥值) */
  credentialKey: string
  configured: boolean
  status: string
  sortOrder: number
  remark?: string
  modelCount: number
  createTime?: string
  updateTime?: string
}

export interface AiProviderSaveData {
  id?: number
  code: string
  displayName: string
  protocol: string
  baseUrl?: string
  credentialKey?: string
  status?: string
  sortOrder?: number
  remark?: string
}

export interface AiModel {
  id: number
  modelType: AiModelType
  providerCode: string
  providerName: string
  protocol: string
  modelKey: string
  displayName: string
  spec: AiModelSpec
  supportsToolCalling: boolean
  status: string
  sortOrder: number
  remark?: string
  providerConfigured: boolean
  available: boolean
  createTime?: string
  updateTime?: string
}

export interface AiModelSaveData {
  id?: number
  modelType: AiModelType
  providerCode: string
  modelKey: string
  displayName: string
  spec: AiModelSpec
  supportsToolCalling?: boolean
  status?: string
  sortOrder?: number
  remark?: string
}

export interface AiFeature {
  code: string
  label: string
  description: string
  modelType: AiModelType
  modelTypeLabel: string
  allowOverride: boolean
  modelId: number | null
  model: AiModel | null
  available: boolean
  disableThinking: boolean
  /** 思考力度：none / low / medium / high；null 表示跟随模型默认 */
  reasoningEffort: string | null
  message: string | null
}

export interface AiModelOption {
  id: number
  displayName: string
  modelKey: string
  providerCode: string
  providerName: string
  spec: AiModelSpec
  supportsToolCalling: boolean
}

export interface AiRuntimeOptions {
  featureCode: string
  featureLabel: string
  modelType: AiModelType
  allowOverride: boolean
  configured: boolean
  defaultModelId: number | null
  message: string | null
  models: AiModelOption[]
}

export interface AiMeta {
  types: { code: string; label: string }[]
  protocols: { code: string; label: string; modelType: string }[]
}

// ---------- 供应商 ----------

export function listAiProviders(keyword?: string) {
  return request<AiProvider[]>({
    url: '/ai/provider/list',
    method: 'get',
    params: keyword ? { keyword } : undefined,
  })
}

export function addAiProvider(data: AiProviderSaveData) {
  return request<AiProvider>({ url: '/ai/provider', method: 'post', data })
}

export function updateAiProvider(data: AiProviderSaveData) {
  return request<AiProvider>({ url: '/ai/provider', method: 'put', data })
}

export function deleteAiProvider(id: number) {
  return request<void>({ url: `/ai/provider/${id}`, method: 'delete' })
}

export function changeAiProviderStatus(id: number, status: string) {
  return request<void>({
    url: `/ai/provider/${id}/status`,
    method: 'put',
    params: { status },
  })
}

// ---------- 模型库 ----------

export function listAiModels(
  params: {
    pageNum?: number
    pageSize?: number
    modelType?: string
    providerCode?: string
    status?: string
    keyword?: string
  } = {}
) {
  return requestTable<AiModel>({ url: '/ai/model/list', method: 'get', params })
}

export function getAiModel(id: number) {
  return request<AiModel>({ url: `/ai/model/${id}`, method: 'get' })
}

export function addAiModel(data: AiModelSaveData) {
  return request<AiModel>({ url: '/ai/model', method: 'post', data })
}

export function updateAiModel(data: AiModelSaveData) {
  return request<AiModel>({ url: '/ai/model', method: 'put', data })
}

export function deleteAiModel(id: number) {
  return request<void>({ url: `/ai/model/${id}`, method: 'delete' })
}

export function changeAiModelStatus(id: number, status: string) {
  return request<void>({
    url: `/ai/model/${id}/status`,
    method: 'put',
    params: { status },
  })
}

export function getAiMeta() {
  return request<AiMeta>({ url: '/ai/model/meta', method: 'get' })
}

/** 功能页运行时选项:默认模型 + 可用模型 */
export function getAiRuntimeOptions(feature: string) {
  return request<AiRuntimeOptions>({
    url: '/ai/model/options',
    method: 'get',
    params: { feature },
  })
}

// ---------- 功能默认模型 ----------

export function listAiFeatures() {
  return request<AiFeature[]>({ url: '/ai/feature/list', method: 'get' })
}

export function bindAiFeature(featureCode: string, modelId: number) {
  return request<AiFeature>({
    url: `/ai/feature/${featureCode}`,
    method: 'put',
    params: { modelId },
  })
}

export function updateAiFeatureThinking(
  featureCode: string,
  disableThinking: boolean
) {
  return request<AiFeature>({
    url: `/ai/feature/${featureCode}/thinking`,
    method: 'put',
    params: { disableThinking },
  })
}

/** 设置功能思考力度：'default' 或空串 = 跟随模型默认 */
export function updateAiFeatureReasoningEffort(
  featureCode: string,
  reasoningEffort: string
) {
  return request<AiFeature>({
    url: `/ai/feature/${featureCode}/reasoning-effort`,
    method: 'put',
    params: { reasoningEffort },
  })
}
