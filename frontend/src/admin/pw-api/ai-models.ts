import { request, requestTable } from '@/admin/pw-api/client'

// ---------- 类型 ----------

export type AiModelType = 'chat' | 'image' | 'rerank'

/** 按模型类型校验的能力参数(对话与绘画字段互斥) */
export interface AiModelSpec {
  temperature?: number | null
  maxTokens?: number | null
  sizes?: string
  defaultSize?: string
  maxCount?: number
  supportReference?: string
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
