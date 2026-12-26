/**
 * 密码箱会话状态:主密钥只存模块级内存变量,永不持久化
 * - 刷新页面密钥即丢失,回到锁定态(重新输入主密码)
 * - 15 分钟无任何交互自动锁定
 * - 「立即锁定」随时手动清钥
 */
import { create } from 'zustand'

export type VaultStatus = 'uninitialized' | 'locked' | 'unlocked'

/** 无操作自动锁定时长 */
const IDLE_LOCK_MS = 15 * 60 * 1000

/** 视为"有操作"的事件(捕获阶段监听,覆盖页面任意位置) */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

interface VaultSessionStore {
  status: VaultStatus
  /** 密钥派生进行中(纯 JS PBKDF2 约 1~3s) */
  busy: boolean
  setBusy: (busy: boolean) => void
}

export const useVaultSession = create<VaultSessionStore>((set) => ({
  status: 'locked',
  busy: false,
  setBusy: (busy) => set({ busy }),
}))

export function setVaultStatus(status: VaultStatus) {
  useVaultSession.setState({ status })
}

let masterKey: Uint8Array | null = null
let idleTimer: ReturnType<typeof setTimeout> | null = null
let activityBound = false

/** 取当前主密钥;未解锁时抛错(调用方应保证仅在 unlocked 状态访问) */
export function getMasterKey(): Uint8Array {
  if (!masterKey) {
    throw new Error('密码箱未解锁')
  }
  return masterKey
}

/** 解锁:持钥并武装空闲监听 */
export function unlockVault(key: Uint8Array) {
  masterKey = key
  useVaultSession.setState({ status: 'unlocked' })
  armIdleLock()
}

/** 锁定:清密钥、停计时;已解密数据随页面组件卸载销毁 */
export function lockVault() {
  masterKey = null
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  useVaultSession.setState({ status: 'locked' })
}

function resetIdleTimer() {
  if (!masterKey) {
    return
  }
  if (idleTimer) {
    clearTimeout(idleTimer)
  }
  idleTimer = setTimeout(() => lockVault(), IDLE_LOCK_MS)
}

function armIdleLock() {
  if (activityBound) {
    resetIdleTimer()
    return
  }
  activityBound = true
  ACTIVITY_EVENTS.forEach((event) => {
    document.addEventListener(event, resetIdleTimer, { capture: true, passive: true })
  })
  resetIdleTimer()
}
