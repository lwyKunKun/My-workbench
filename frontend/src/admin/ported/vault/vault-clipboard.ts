/**
 * 密码箱剪贴板阅后即焚:复制敏感内容后 30 秒写空串覆盖
 *
 * 注意:Clipboard API 要求 document 处于前台焦点,复制后用户往往已切去
 * 其他窗口粘贴,到点直接写空会被浏览器拒绝。因此到点时若失焦,登记待清
 * 状态,监听 focus/visibilitychange,待窗口回到前台后立即补写空串
 * (与主流密码管理器行为一致);再次复制会重置计时。
 */
import { toast } from 'sonner'

const BURN_DELAY_MS = 30_000

let burnTimer: ReturnType<typeof setTimeout> | null = null
let burnPending = false
let burnListenerBound = false

/** 窗口回到前台时补行清空(仅在有待清任务时生效) */
function bindBurnListeners() {
  if (burnListenerBound) {
    return
  }
  burnListenerBound = true
  const tryBurn = () => {
    if (!burnPending || !document.hasFocus()) {
      return
    }
    burnPending = false
    void navigator.clipboard.writeText('').catch(() => {})
  }
  window.addEventListener('focus', tryBurn)
  document.addEventListener('visibilitychange', tryBurn)
}

/**
 * 复制凭证内容(账号/密码/密钥统一走这里)
 * @returns 是否复制成功
 */
export async function copyVaultSecret(value: string, label = '内容'): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    toast.error('复制失败,请手动选择文本')
    return false
  }
  toast.success(`已复制${label},30 秒后自动清空剪贴板`)
  if (burnTimer) {
    clearTimeout(burnTimer)
  }
  burnPending = false
  burnTimer = setTimeout(() => {
    burnTimer = null
    if (document.hasFocus()) {
      void navigator.clipboard.writeText('').catch(() => {})
    } else {
      // 到点时窗口不在前台:登记待清,回前台后立即补写空串
      burnPending = true
      bindBurnListeners()
    }
  }, BURN_DELAY_MS)
  return true
}
