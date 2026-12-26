import { request, requestTable } from '@/admin/pw-api/client'
import type {
  JobListParams,
  JobLogListParams,
  SysJob,
  SysJobLog,
} from '@/admin/pw-api/types'

// ---------- 定时任务 ----------

export function listJob(params: JobListParams) {
  return requestTable<SysJob>({ url: '/monitor/job/list', method: 'get', params })
}

export function getJob(jobId: number) {
  return request<SysJob>({ url: `/monitor/job/${jobId}`, method: 'get' })
}

export function addJob(data: SysJob) {
  return request<void>({ url: '/monitor/job', method: 'post', data })
}

export function updateJob(data: SysJob) {
  return request<void>({ url: '/monitor/job', method: 'put', data })
}

export function deleteJob(jobIds: number | number[] | string) {
  return request<void>({
    url: `/monitor/job/${Array.isArray(jobIds) ? jobIds.join(',') : jobIds}`,
    method: 'delete',
  })
}

/** status=1 暂停,否则恢复 */
export function changeJobStatus(jobId: number, status: '0' | '1') {
  return request<void>({
    url: '/monitor/job/changeStatus',
    method: 'put',
    data: { jobId, status },
  })
}

/** 立即执行一次 */
export function runJob(jobId: number) {
  return request<void>({ url: '/monitor/job/run', method: 'put', data: { jobId } })
}

// ---------- 任务日志 ----------

export function listJobLog(params: JobLogListParams) {
  return requestTable<SysJobLog>({
    url: '/monitor/jobLog/list',
    method: 'get',
    params,
  })
}

export function deleteJobLog(jobLogIds: number | number[] | string) {
  return request<void>({
    url: `/monitor/jobLog/${
      Array.isArray(jobLogIds) ? jobLogIds.join(',') : jobLogIds
    }`,
    method: 'delete',
  })
}

export function cleanJobLog() {
  return request<void>({ url: '/monitor/jobLog/clean', method: 'delete' })
}
