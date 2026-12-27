import { request } from '@/admin/pw-api/client'
import type {
  ConceptData,
  DataTaskStatus,
  FullDataResponse,
  FullReport,
  FundFlowDaily,
  FundFlowMinute,
  Quote,
  ReportListResponse,
  ReportTaskStatus,
  Snapshot,
  Valuation,
} from './types'

// ---------- 股票工作台（a-stock-data-desktop 能力移植，零 token 数据查询） ----------

/** 实时行情（腾讯，可批量）：返回 {原始code: Quote} */
export function fetchQuote(codes: string[]) {
  return request<Record<string, Quote>>({
    url: '/stock/quote',
    method: 'get',
    params: { codes: codes.join(',') },
  })
}

/** 完整估值 —— 前向PE/PEG/消化年限，服务端直接出结论 */
export function fetchValuation(code: string) {
  return request<Valuation>({ url: `/stock/valuation/${code}`, method: 'get' })
}

/** 资金流 —— 分钟级（当日）+ 日级（5/20/60日聚合） */
export function fetchFundFlow(code: string) {
  return request<{ minute: FundFlowMinute; daily: FundFlowDaily }>({
    url: `/stock/fundflow/${code}`,
    method: 'get',
  })
}

/** 个股所属板块/概念归属 */
export function fetchConcept(code: string) {
  return request<ConceptData>({ url: `/stock/concept/${code}`, method: 'get' })
}

/** 全维度快照 —— 行情+估值+资金流+概念 一次拿全（并发聚合，零 token） */
export function fetchSnapshot(code: string) {
  return request<Snapshot>({ url: `/stock/snapshot/${code}`, method: 'get' })
}

// ---------- 全维度纯数据（collect 任务 + 轮询 + 按日缓存） ----------

/** 发起全维度采集：当日已有缓存直接 done，否则后台并发抓取 */
export function collectMarketData(code: string, refresh = false) {
  return request<DataTaskStatus>({
    url: `/stock/data/${code}/collect`,
    method: 'post',
    data: { refresh },
  })
}

/** 查询采集进度 */
export function fetchMarketDataStatus(code: string) {
  return request<DataTaskStatus>({
    url: `/stock/data/${code}/status`,
    method: 'get',
  })
}

/** 获取完整十二章数据（含各章 Markdown 表格） */
export function fetchMarketFullData(code: string, date?: string) {
  return request<FullDataResponse>({
    url: `/stock/data/${code}`,
    method: 'get',
    params: date ? { date } : undefined,
  })
}

// ---------- AI 全维度报告（模型中心 stock_report + 按日缓存 + 归档） ----------

/** 发起 AI 报告生成：当日已有报告且非 refresh 直接返回缓存，否则后台分章生成 */
export function generateStockReport(
  code: string,
  opts: { refresh?: boolean; modelId?: number | null } = {}
) {
  return request<ReportTaskStatus>({
    url: `/stock/report/${code}/generate`,
    method: 'post',
    data: { refresh: opts.refresh ?? false, modelId: opts.modelId ?? null },
  })
}

/** 查询报告生成/重试进度 */
export function fetchStockReportStatus(code: string) {
  return request<ReportTaskStatus>({
    url: `/stock/report/${code}/status`,
    method: 'get',
  })
}

/** 单章重试（后端异步执行，前端轮询 status 后重新拉取报告） */
export function retryStockReportChapter(code: string, key: string) {
  return request<ReportTaskStatus>({
    url: `/stock/report/${code}/chapter/${key}/retry`,
    method: 'post',
  })
}

/** 读取报告（未生成时返回 null） */
export async function fetchStockReport(code: string, date?: string) {
  const r = await request<FullReport | null>({
    url: `/stock/report/${code}`,
    method: 'get',
    params: date ? { date } : undefined,
  })
  return r ?? null
}

/** 读取报告 Markdown 全文 */
export async function fetchStockReportMarkdown(code: string, date?: string) {
  const r = await request<string>({
    url: `/stock/report/${code}/markdown`,
    method: 'get',
    params: date ? { date } : undefined,
  })
  return r ?? ''
}

/** 归档报告列表（支持日期/行业/关键词筛选与分页） */
export function fetchStockReportList(params: {
  date?: string
  industry?: string
  keyword?: string
  page?: number
  pageSize?: number
}) {
  return request<ReportListResponse>({
    url: '/stock/report/list',
    method: 'get',
    params,
  })
}

export * from './types'
