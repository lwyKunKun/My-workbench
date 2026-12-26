import { request } from '@/admin/pw-api/client'
import type {
  CaptchaImage,
  GetInfoResult,
  LoginBody,
  RouterVo,
} from '@/admin/pw-api/types'

/** 获取文字点选验证码 */
export function getCaptchaImage() {
  return request<CaptchaImage>({ url: '/captchaImage', method: 'get' })
}

/** 登录,返回 Sa-Token 令牌 */
export function login(data: LoginBody) {
  return request<{ token: string }>({ url: '/login', method: 'post', data })
}

/** 退出登录 */
export function logout() {
  return request<void>({ url: '/logout', method: 'post' })
}

/** 当前登录用户信息与权限集合 */
export function getInfo() {
  return request<GetInfoResult>({ url: '/getInfo', method: 'get' })
}

/** 动态菜单路由树 */
export function getRouters() {
  return request<RouterVo[]>({ url: '/getRouters', method: 'get' })
}
