import { request, requestTable } from '@/admin/pw-api/client'
import type {
  LogininforListParams,
  OperLogListParams,
  SysLogininfor,
  SysOperLog,
} from '@/admin/pw-api/types'

// ---------- 登录日志 ----------

export function listLogininfor(params: LogininforListParams) {
  return requestTable<SysLogininfor>({
    url: '/monitor/logininfor/list',
    method: 'get',
    params,
  })
}

export function deleteLogininfor(infoIds: number | number[] | string) {
  return request<void>({
    url: `/monitor/logininfor/${
      Array.isArray(infoIds) ? infoIds.join(',') : infoIds
    }`,
    method: 'delete',
  })
}

export function cleanLogininfor() {
  return request<void>({ url: '/monitor/logininfor/clean', method: 'delete' })
}

// ---------- 操作日志 ----------

export function listOperlog(params: OperLogListParams) {
  return requestTable<SysOperLog>({
    url: '/monitor/operlog/list',
    method: 'get',
    params,
  })
}

export function getOperlog(operId: number) {
  return request<SysOperLog>({
    url: `/monitor/operlog/${operId}`,
    method: 'get',
  })
}

export function deleteOperlog(operIds: number | number[] | string) {
  return request<void>({
    url: `/monitor/operlog/${
      Array.isArray(operIds) ? operIds.join(',') : operIds
    }`,
    method: 'delete',
  })
}

export function cleanOperlog() {
  return request<void>({ url: '/monitor/operlog/clean', method: 'delete' })
}
