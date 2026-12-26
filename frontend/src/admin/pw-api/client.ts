import axios, { type AxiosError, type AxiosRequestConfig } from 'axios'
import { toast } from 'sonner'
import { getAdminToken, setAdminToken } from '@/admin/api/client'

/**
 * personal-work API 客户端桥接版：
 * - baseURL 为空：后台接口直接挂在根路径（/system/**、/kb/** 等），/api/** 属于场景 OS
 * - token 读取 wb_admin_token（localStorage），与旧 admin 客户端共用
 * - 业务码 200 成功；401 清 token 回 /admin/login
 * - request 额外兼容 rows/data 数组回退；requestTable 兼容 data 数组回退
 */
export interface ApiEnvelope {
  code: number
  msg: string
}

export class ApiError extends Error {
  code: number
  constructor(msg: string, code = 500) {
    super(msg)
    this.name = 'ApiError'
    this.code = code
  }
}

const UNAUTHORIZED = 401

/** 未登录时跳转登录页并带上回跳地址 */
function redirectToSignIn() {
  const current = window.location.pathname + window.location.search
  const target = `/admin/login?redirect=${encodeURIComponent(current)}`
  if (window.location.pathname !== '/admin/login') {
    window.location.replace(target)
  }
}

/** friend 路径 → workbench 后端真实路径 */
function rewriteUrl(url: string): string {
  // 定时任务日志：friend /monitor/jobLog/** → 我们 /monitor/job/log/**
  if (url.startsWith('/monitor/jobLog/')) {
    return url.replace('/monitor/jobLog/', '/monitor/job/log/')
  }
  // 缓存取值：friend /monitor/cache/getValue/{name}/{key} → 我们 ?key=
  const m = url.match(/^\/monitor\/cache\/getValue\/([^/]+)\/(.+)$/)
  if (m) {
    return `/monitor/cache/getValue?cacheName=${encodeURIComponent(decodeURIComponent(m[1]))}&key=${encodeURIComponent(decodeURIComponent(m[2]))}`
  }
  return url
}

const client = axios.create({
  baseURL: '',
  timeout: 15000,
})

client.interceptors.request.use((config) => {
  const token = getAdminToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (config.url) {
    config.url = rewriteUrl(config.url)
  }
  // AI Skills 列表是 TableDataInfo 但 friend 用 request 解包：拉全量
  if (config.url === '/ai/skill/list' && config.method === 'get') {
    config.params = { pageSize: 100, ...(config.params ?? {}) }
  }
  // FormData 交由浏览器自动设置 multipart boundary
  if (config.data instanceof FormData) {
    delete config.headers?.['Content-Type']
  }
  return config
})

client.interceptors.response.use(
  // 后端所有业务响应均为 HTTP 200，按 body.code 判定成败
  (resp) => {
    const body = resp.data
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 200) return resp

      const err = new ApiError(body.msg || '操作失败', body.code)
      if (body.code === UNAUTHORIZED) {
        toast.error(body.msg || '登录信息已过期，请重新登录')
        setAdminToken(null)
        redirectToSignIn()
      } else {
        toast.error(err.message)
      }
      return Promise.reject(err)
    }
    // 非封装响应（如文件流）直接放行
    return resp
  },
  (error: AxiosError) => {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.error('[api]', error.config?.url, error.message)
    }
    const status = error.response?.status
    const data = error.response?.data as
      | { msg?: string; message?: string; error?: string }
      | undefined
    const isLoginPage = window.location.pathname.startsWith('/admin/login')

    if (status === UNAUTHORIZED) {
      const msg = data?.msg || '登录信息已过期，请重新登录'
      if (!isLoginPage) toast.error(msg)
      setAdminToken(null)
      redirectToSignIn()
      return Promise.reject(new ApiError(msg, UNAUTHORIZED))
    }

    let msg = data?.msg || data?.message
    const rawErr = data?.error
    if (!msg && rawErr && rawErr !== 'Bad Request' && rawErr !== 'Internal Server Error' && rawErr !== 'Not Found') {
      msg = rawErr
    }
    if (!msg) {
      if (error.code === 'ECONNABORTED') {
        msg = '请求超时，请稍后重试'
      } else if (!error.response) {
        msg = '网络异常，请检查连接后重试'
      } else if (status === 400) {
        msg = '请求参数有误，请检查填写内容（如时间格式、数字或必填项）'
      } else if (status === 403) {
        msg = '没有权限执行该操作'
      } else if (status === 404) {
        msg = '请求的数据或接口不存在'
      } else {
        msg = `操作失败（服务器错误 ${status ?? ''}），请稍后重试`
      }
    }
    const err = new ApiError(msg, status ?? 500)
    if (!isLoginPage) {
      toast.error(msg)
    }
    return Promise.reject(err)
  }
)

/** 请求并解包 R<T>：优先 data；否则回退 rows 数组（TableDataInfo 被 request 解包的场景） */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const resp = await client.request<ApiEnvelope & { data?: T; rows?: T[] }>(
    config
  )
  const body = resp.data as ApiEnvelope & { data?: T; rows?: T[] }
  // 标签汇总 [{tag,count}] → friend 期望 string[]
  if (
    config.url === '/flash/note/tags' &&
    Array.isArray(body.data) &&
    body.data.length > 0 &&
    typeof body.data[0] === 'object'
  ) {
    return (body.data as { tag: string }[]).map((d) => d.tag) as T
  }
  if (body.data != null) return body.data
  if (Array.isArray(body.rows)) return body.rows as T
  // /ai/usage/today 暂无后端实现：返回空统计，页面正常渲染
  if (config.url === '/ai/usage/today') {
    return {
      date: new Date().toISOString().slice(0, 10),
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      callCount: 0,
      items: [],
    } as T
  }
  return undefined as T
}

/** 请求分页接口：兼容 rows 数组与 data 数组两种返回 */
export async function requestTable<T>(
  config: AxiosRequestConfig
): Promise<{ total: number; rows: T[] }> {
  const resp = await client.request<
    ApiEnvelope & { total?: number; rows?: T[]; data?: T[] }
  >(config)
  const body = resp.data
  if (Array.isArray(body.rows)) {
    return { total: body.total ?? body.rows.length, rows: body.rows }
  }
  if (Array.isArray(body.data)) {
    return { total: body.data.length, rows: body.data }
  }
  return { total: 0, rows: [] }
}

export default client
