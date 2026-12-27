/** 股票工作台 API 类型 —— 字段名对齐 a-stock-data-desktop 后端 JSON 契约 */

export interface Quote {
  name: string
  price: number
  last_close: number
  open: number
  change_amt: number
  change_pct: number
  high: number
  low: number
  amount_wan: number
  turnover_pct: number
  pe_ttm: number
  amplitude_pct: number
  float_mcap_yi: number
  mcap_yi: number
  pb: number
  limit_up: number
  limit_down: number
  vol_ratio: number
  pe_static: number
  is_stale: boolean
  stale_reason?: string
}

export interface Valuation {
  code: string
  name: string
  price: number
  is_stale: boolean
  mcap_yi: number
  pe_ttm: number
  pe_static: number
  pb: number
  turnover_pct: number
  covered: boolean
  analyst_count: number
  eps_cur?: number | null
  eps_next?: number | null
  pe_fwd?: number | null
  cagr_pct?: number | null
  peg?: number | null
  peg_verdict?: string | null
  digest_years?: number | null
  error?: string
}

export interface FundFlowLastPoint {
  time: string
  main_net_cum: number
  super_net_cum: number
}

export interface FundFlowMinute {
  points?: number
  main_net_total?: number
  main_net_total_wan?: number
  last?: FundFlowLastPoint | null
  signal?: string
  available?: boolean
  note?: string
}

export interface FundFlowWindows {
  '5d': number
  '20d': number
  '60d': number
  total_days: number
}

export interface FundFlowDaily {
  windows?: FundFlowWindows | Record<string, never>
  trend?: string
  source?: string
  latest_date?: string
  note?: string
}

export interface ConceptBoard {
  name: string
  code: string
  change_pct: number | string | null
  lead_stock: string
}

export interface ConceptData {
  total?: number
  tags?: string[]
  boards?: ConceptBoard[]
  error?: string
}

export interface Snapshot {
  code: string
  quote?: Quote | Record<string, never>
  valuation?: Valuation
  fund_flow_minute?: FundFlowMinute
  fund_flow_daily?: FundFlowDaily
  concept?: ConceptData
}

// ---------- 全维度纯数据（按日缓存，零 token） ----------

export interface DataChapter {
  key: string
  title: string
  data_md: string
}

export interface DataTaskStatus {
  code: string
  task_id?: string
  status: string
  cached?: boolean
  current_chapter?: string | null
  error?: string | null
  fetched_at?: string
  progress?: { done: number; total: number }
  updated_at?: string
  created_at?: string
  reused_report?: boolean
}

export interface FullDataResponse {
  code: string
  name: string
  fetched_at: string
  cached: boolean
  chapters: DataChapter[]
  errors: Record<string, string[]>
  source_errors: Record<string, string>
  snapshot?: Record<string, unknown>
}

// ---------- AI 全维度报告（模型中心 stock_report） ----------

export type ReportChapterState =
  | 'pending'
  | 'fetching'
  | 'data_ok'
  | 'data_failed'
  | 'generating'
  | 'ok'
  | 'comment_failed'

export interface ReportChapterBrief {
  key: string
  title: string
  state: ReportChapterState | string
}

export interface ReportChapter {
  key: string
  title: string
  state: ReportChapterState | string
  data_md?: string
  comment_md?: string
  error?: string
  usage?: Record<string, number>
  data_warnings?: string[]
}

export interface ReportMeta {
  code?: string
  name?: string
  generated_at?: string
  model?: string
  model_name?: string
  duration_s?: number
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
  data_errors?: Record<string, unknown>
  industry?: string | null
  concept_tags?: string[]
  price?: number | null
  change_pct?: number | null
  pe_ttm?: number | null
  source?: string
}

export interface FullReport {
  code: string
  name: string
  meta: ReportMeta
  chapters: ReportChapter[]
  snapshot?: Record<string, unknown>
  full_markdown: string
}

export interface ReportTaskStatus {
  code: string
  task_id?: string
  operation?: string
  status: string
  cached?: boolean
  already_running?: boolean
  current_chapter?: string | null
  chapters?: ReportChapterBrief[]
  progress?: { done: number; total: number }
  error?: string | null
  created_at?: string
  updated_at?: string
}

export interface ReportListItem {
  market?: string
  code: string
  name: string
  date: string
  industry: string
  source?: string
  generated_at: string
  model: string
  total_tokens: number
  duration_s: number
  price: number | null
  change_pct: number | null
  pe_ttm: number | null
}

export interface ReportListResponse {
  items: ReportListItem[]
  dates: string[]
  industries: string[]
  total: number
  page: number
  page_size: number
  total_pages: number
}
