import { request } from '@/admin/pw-api/client'
import type {
  DatasourceAiAdvice,
  DatasourceHealth,
  DatasourceSyncOverview,
  DatasourceSyncReport,
} from './types'

/** 同步状态 + 数据源健康总览 */
export function getDatasourceSyncOverview() {
  return request<DatasourceSyncOverview>({
    url: '/stock/datasource-sync/overview',
    method: 'get',
  })
}

/** 更新报告（零 token） */
export function getDatasourceSyncReport() {
  return request<DatasourceSyncReport>({
    url: '/stock/datasource-sync/report',
    method: 'get',
  })
}

/** 立即检查（手动触发一轮版本巡检） */
export function checkDatasourceSyncNow() {
  return request<DatasourceSyncOverview>({
    url: '/stock/datasource-sync/check',
    method: 'post',
    timeout: 60000,
  })
}

/** 「知道了」：人工完成移植后推进基线 */
export function acknowledgeDatasourceSync() {
  return request<DatasourceSyncOverview>({
    url: '/stock/datasource-sync/acknowledge',
    method: 'post',
  })
}

/** AI 移植建议（同版本区间缓存；regenerate=true 强制重新生成） */
export function getDatasourceAiAdvice(regenerate = false) {
  return request<DatasourceAiAdvice>({
    url: '/stock/datasource-sync/ai-advice',
    method: 'post',
    data: { regenerate },
    timeout: 180000,
  })
}

/** 手动触发一轮健康探活 */
export function runDatasourceHealthCheck() {
  return request<DatasourceHealth>({
    url: '/stock/datasource-sync/health-check',
    method: 'post',
    timeout: 120000,
  })
}

export * from './types'
