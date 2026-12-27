/** GitHub 项目作者更新监控配置（接口返回脱敏 VO，不回传 token/secret 明文） */
export interface GitHubWatchConfig {
  enabled: boolean
  intervalMinutes: number
  githubTokenSet: boolean
  webhookUrl: string
  webhookSecretSet: boolean
  lastCheckTime?: string | null
  lastStatus?: string
  rateLimitResetAt?: string | null
}

export interface GitHubWatchOverview {
  config: GitHubWatchConfig
  watchedCount: number
  totalCount: number
}

export interface GitHubWatchConfigUpdate {
  enabled?: boolean
  intervalMinutes?: number
  githubToken?: string
  clearGithubToken?: boolean
  webhookUrl?: string
  webhookSecret?: string
  clearWebhookSecret?: boolean
}

export interface GitHubWatchCheckResult {
  summary: string
  checked?: number
  okCount?: number
  failCount?: number
  baselineCount?: number
  notModifiedCount?: number
  releasePushCount?: number
  commitPushCount?: number
  webhookError?: string | null
  skipped?: boolean
  rateLimited?: boolean
}

export interface GitHubWatchTestResult {
  webhookTested: boolean
  webhookError?: string | null
  message: string
}

export interface GitHubRepoWatchUpdate {
  watchEnabled?: boolean
  watchEvents?: string
}

