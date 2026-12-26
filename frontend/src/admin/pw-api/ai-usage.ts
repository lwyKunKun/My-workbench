import { request } from '@/admin/pw-api/client'

/** AI 用量明细项(按功能码+模型名分组) */
export interface AiUsageFeatureItem {
  featureCode: string
  featureName: string
  modelName: string
  calls: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

/** 今日 AI 用量统计(全局口径) */
export interface AiUsageToday {
  date: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  callCount: number
  items: AiUsageFeatureItem[]
}

/** 今日 AI 用量(供 /today 面板卡片) */
export function getAiUsageToday() {
  return request<AiUsageToday>({ url: '/ai/usage/today', method: 'get' })
}
