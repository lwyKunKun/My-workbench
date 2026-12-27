/** 模型上新记录状态：baseline=首次基线存量未接入 / new=新发布 / imported=已入库 / ignored=已忽略 */
export type ModelReleaseStatus = 'baseline' | 'new' | 'imported' | 'ignored'

export interface ModelRelease {
  id: number
  providerCode: string
  providerName: string
  modelKey: string
  displayName: string
  contextLength?: number | null
  abilitySummary?: string
  status: ModelReleaseStatus
  /** 0=未读，1=已读 */
  readFlag: string
  firstSeenAt?: string | null
  readAt?: string | null
}

export interface ModelWatchConfig {
  enabled: boolean
  intervalHours: number
  providerCodes: string[]
  baselinedProviders: string[]
  webhookUrl: string
  webhookSecretSet: boolean
  lastCheckTime?: string | null
  lastStatus?: string
}

export interface ModelWatchOverview {
  config: ModelWatchConfig
  unreadCount: number
  counts: {
    all: number
    unhandled: number
    imported: number
    ignored: number
  }
}

export interface ModelWatchCheckResult {
  summary: string
  checkedCount: number
  okCount: number
  newCount: number
  baselineCount: number
  webhookError?: string | null
  newReleases: ModelRelease[]
  providerResults: {
    providerCode: string
    ok: boolean
    message: string
  }[]
}

export interface ModelWatchUnread {
  count: number
  rows: ModelRelease[]
}

export interface ModelWatchConfigUpdate {
  enabled?: boolean
  intervalHours?: number
  providerCodes?: string[]
  webhookUrl?: string
  webhookSecret?: string
  clearWebhookSecret?: boolean
}
