import { request } from '@/admin/pw-api/client'
import type { GitHubRepo } from '@/admin/pw-api/types'
import type {
  GitHubRepoWatchUpdate,
  GitHubWatchCheckResult,
  GitHubWatchConfig,
  GitHubWatchConfigUpdate,
  GitHubWatchOverview,
  GitHubWatchTestResult,
} from './types'

export function getGitHubWatchOverview() {
  return request<GitHubWatchOverview>({ url: '/github/watch/overview', method: 'get' })
}

export function updateGitHubWatchConfig(data: GitHubWatchConfigUpdate) {
  return request<GitHubWatchConfig>({ url: '/github/watch/config', method: 'put', data })
}

export function runGitHubWatchCheck() {
  return request<GitHubWatchCheckResult>({
    url: '/github/watch/check',
    method: 'post',
    timeout: 90000,
  })
}

export function updateGitHubRepoWatch(id: number, data: GitHubRepoWatchUpdate) {
  return request<GitHubRepo>({
    url: `/github/watch/repos/${id}/watch`,
    method: 'put',
    data,
  })
}

export function sendGitHubWatchTestPush(data?: {
  webhookUrl?: string
  webhookSecret?: string
}) {
  return request<GitHubWatchTestResult>({
    url: '/github/watch/test-push',
    method: 'post',
    data: data ?? {},
  })
}

export * from './types'
