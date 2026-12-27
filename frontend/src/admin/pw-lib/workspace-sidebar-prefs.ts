import { getAdminToken } from '@/admin/api/client'

/**
 * 工作台侧栏本机偏好：显隐 / 组内排序 / 分组折叠。
 * 按登录用户隔离（多用户互不影响）；只存本机 localStorage，不做后台配置。
 */

export interface WsSidebarPrefs {
  /** 隐藏项 id（全局面） */
  hidden: string[]
  /** 组内顺序：groupId -> 有序 id 数组（缺省的 id 按默认顺序追加在末尾） */
  order: Record<string, string[]>
  /** 折叠的组 id */
  collapsed: string[]
}

export const EMPTY_PREFS: WsSidebarPrefs = { hidden: [], order: {}, collapsed: [] }

/** 现在还没有多用户，先按 token 区分（同一浏览器换账号互不影响）；匿名共用一份 */
function storageKey(): string {
  const t = getAdminToken()
  const who = t ? t.slice(-12) : 'anon'
  return `wb_ws_sidebar_prefs:v1:${who}`
}

export function loadPrefs(username?: string): WsSidebarPrefs {
  const key = username ? `wb_ws_sidebar_prefs:v1:${username}` : storageKey()
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return EMPTY_PREFS
    const parsed = JSON.parse(raw) as Partial<WsSidebarPrefs>
    return normalize(parsed)
  } catch {
    return EMPTY_PREFS
  }
}

export function savePrefs(prefs: WsSidebarPrefs, username?: string): void {
  const key = username ? `wb_ws_sidebar_prefs:v1:${username}` : storageKey()
  try {
    localStorage.setItem(key, JSON.stringify(normalize(prefs)))
  } catch {
    // 存储不可用（隐私模式等）静默降级：偏好仅本次会话生效
  }
}

export function clearPrefs(username?: string): void {
  const key = username ? `wb_ws_sidebar_prefs:v1:${username}` : storageKey()
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

function normalize(p: Partial<WsSidebarPrefs> | null | undefined): WsSidebarPrefs {
  return {
    hidden: Array.isArray(p?.hidden) ? p!.hidden.filter((x) => typeof x === 'string') : [],
    order: p?.order && typeof p.order === 'object'
      ? Object.fromEntries(
          Object.entries(p.order).filter(
            ([, v]) => Array.isArray(v) && v.every((x) => typeof x === 'string')
          )
        )
      : {},
    collapsed: Array.isArray(p?.collapsed) ? p!.collapsed.filter((x) => typeof x === 'string') : [],
  }
}

/**
 * 把默认顺序按偏好重排：先按 order[groupId] 中出现的 id 排，未出现在偏好里的
 * （新入口）按默认顺序追加在末尾——保证未来新增入口不丢失。
 */
export function applyOrder(defaultIds: string[], order: string[] | undefined): string[] {
  if (!order || order.length === 0) return defaultIds
  const known = order.filter((id) => defaultIds.includes(id))
  const rest = defaultIds.filter((id) => !known.includes(id))
  return [...known, ...rest]
}

/** 显隐过滤 */
export function applyHidden(ids: string[], hidden: string[] | undefined): string[] {
  if (!hidden || hidden.length === 0) return ids
  const h = new Set(hidden)
  return ids.filter((id) => !h.has(id))
}
