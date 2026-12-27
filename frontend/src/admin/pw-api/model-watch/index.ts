import { request, requestTable } from '@/admin/pw-api/client'
import type {
  ModelRelease,
  ModelWatchCheckResult,
  ModelWatchConfigUpdate,
  ModelWatchOverview,
  ModelWatchUnread,
} from './types'

export function getModelWatchOverview() {
  return request<ModelWatchOverview>({ url: '/ai/model-watch/overview', method: 'get' })
}

export function updateModelWatchConfig(data: ModelWatchConfigUpdate) {
  return request<ModelWatchOverview>({ url: '/ai/model-watch/config', method: 'put', data })
}

export function runModelWatchCheck() {
  return request<ModelWatchCheckResult>({ url: '/ai/model-watch/check', method: 'post' })
}

export function listModelReleases(params: { status?: string; pageNum?: number; pageSize?: number }) {
  return requestTable<ModelRelease>({ url: '/ai/model-watch/releases', method: 'get', params })
}

export function getUnreadModelReleases() {
  return request<ModelWatchUnread>({ url: '/ai/model-watch/unread', method: 'get' })
}

export function markModelReleasesRead(data: { ids?: number[]; all?: boolean }) {
  return request<void>({ url: '/ai/model-watch/read', method: 'put', data })
}

export function importModelRelease(id: number) {
  return request<{ modelId: number; alreadyExisted: boolean; release: ModelRelease }>({
    url: `/ai/model-watch/${id}/import`,
    method: 'post',
  })
}

export function ignoreModelRelease(id: number) {
  return request<ModelRelease>({ url: `/ai/model-watch/${id}/ignore`, method: 'put' })
}

export function sendModelWatchTestPush(data?: { webhookUrl?: string; webhookSecret?: string }) {
  return request<{ webhookTested: boolean; webhookError?: string | null; message: string }>({
    url: '/ai/model-watch/test-push',
    method: 'post',
    data: data ?? {},
  })
}

export * from './types'
