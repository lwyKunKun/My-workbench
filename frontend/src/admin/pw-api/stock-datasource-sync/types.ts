/** 上游数据源同步 · 健康探活单个端点状态 */
export interface DatasourceHealthEndpoint {
  name: string
  title: string
  javaFile: string
  status: 'ok' | 'fail' | 'pending'
  healthy?: boolean
  latencyMs?: number
  lastOkAt?: string | null
  lastFailAt?: string | null
  failReason?: string
  failStreak?: number
}

/** 数据源健康总览 */
export interface DatasourceHealth {
  total: number
  okCount: number
  pendingCount: number
  unhealthyNames: string[]
  endpoints: DatasourceHealthEndpoint[]
}

/** 数据源同步总览（版本状态 + 健康） */
export interface DatasourceSyncOverview {
  repoUrl: string
  skillUrl: string
  baseSha: string
  baseVersion: string
  lastSeenSha: string
  lastSeenVersion: string
  updateAvailable: boolean
  lastCheckTime?: string | null
  lastStatus?: string
  health: DatasourceHealth
}

/** 更新报告中的提交 */
export interface DatasourceSyncCommit {
  sha: string
  message: string
  date?: string
}

/** 台账映射后的函数条目 */
export interface DatasourceImpactedFunc {
  func: string
  title?: string
  skillSection?: string
  javaFile?: string
  javaMethod?: string
}

/** 更新报告（release notes 摘要 + 变更函数 + 三档映射） */
export interface DatasourceSyncReport {
  updateAvailable: boolean
  baseVersion?: string
  headVersion?: string
  baseSha?: string
  headSha?: string
  message?: string
  summary?: string
  compareError?: string
  commits?: DatasourceSyncCommit[]
  changedSections?: string[]
  impacted?: DatasourceImpactedFunc[]
  unported?: DatasourceImpactedFunc[]
  unknownFunctions?: string[]
  generatedAt?: string
}

/** AI 移植建议中的单条建议 */
export interface DatasourceAiSuggestion {
  func?: string
  javaFile?: string
  suggestion?: string
  codeDiff?: string
}

/** AI 移植建议结果 */
export interface DatasourceAiAdvice {
  updateAvailable?: boolean
  model?: string
  generatedAt?: string
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
  suggestions?: DatasourceAiSuggestion[]
  notice?: string
}
