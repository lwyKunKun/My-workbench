import type {
  GitHubRepo,
  GitHubRepoListParams,
  GitHubRepoPreview,
} from '@/admin/pw-api/types'
import { request, requestTable } from '@/admin/pw-api/client'

export function listGitHubRepos(params: GitHubRepoListParams = {}) {
  return requestTable<GitHubRepo>({
    url: '/github/repo/list',
    method: 'get',
    params,
  })
}

export function getGitHubRepo(id: number) {
  return request<GitHubRepo>({ url: `/github/repo/${id}`, method: 'get' })
}

export function addGitHubRepo(data: Partial<GitHubRepo>) {
  return request<GitHubRepo>({ url: '/github/repo', method: 'post', data })
}

export function updateGitHubRepo(data: Partial<GitHubRepo>) {
  return request<GitHubRepo>({ url: '/github/repo', method: 'put', data })
}

export function deleteGitHubRepos(ids: number | number[] | string) {
  return request<void>({
    url: `/github/repo/${Array.isArray(ids) ? ids.join(',') : ids}`,
    method: 'delete',
  })
}

/** 自动拉取 GitHub 元信息与 README(不落库) */
export function fetchGitHubRepoPreview(repoUrl: string) {
  return request<GitHubRepoPreview>({
    url: '/github/repo/fetch-preview',
    method: 'post',
    data: { repoUrl },
    // 远端抓取可能接近后端超时上限,单独放宽
    timeout: 20000,
  })
}

export function refreshGitHubRepo(id: number) {
  return request<GitHubRepo>({
    url: `/github/repo/${id}/refresh`,
    method: 'post',
    timeout: 20000,
  })
}

export function resyncGitHubRepo(id: number) {
  return request<void>({ url: `/github/repo/${id}/resync`, method: 'post' })
}
