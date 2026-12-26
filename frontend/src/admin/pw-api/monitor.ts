import { request } from '@/admin/pw-api/client'
import type { CacheInfoResult, DbInfo, ServerInfo } from '@/admin/pw-api/types'

// ---------- 服务监控 ----------

export function getServerInfo() {
  return request<ServerInfo>({ url: '/monitor/server', method: 'get' })
}

// ---------- 缓存监控 ----------

export function getCacheInfo() {
  return request<CacheInfoResult>({ url: '/monitor/cache', method: 'get' })
}

/** 缓存名称 → 键前缀映射 */
export function getCacheNames() {
  return request<Record<string, string>>({
    url: '/monitor/cache/getNames',
    method: 'get',
  })
}

export function getCacheKeys(cacheName: string) {
  return request<string[]>({
    url: `/monitor/cache/getKeys/${encodeURIComponent(cacheName)}`,
    method: 'get',
  })
}

export function getCacheValue(cacheName: string, cacheKey: string) {
  return request<unknown>({
    url: `/monitor/cache/getValue/${encodeURIComponent(
      cacheName
    )}/${encodeURIComponent(cacheKey)}`,
    method: 'get',
  })
}

// ---------- 数据库监控 ----------

export function getDbInfo() {
  return request<DbInfo>({ url: '/monitor/db', method: 'get' })
}
