import { toast } from 'sonner'
import { ApiError } from '@/admin/pw-api/client'

/**
 * mutation 兜底错误处理:业务错误(ApiError)在 axios 拦截器里已 toast,不再重复;
 * 其余未知错误统一提示。
 */
export function handleServerError(error: unknown) {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.log(error)
  }

  if (error instanceof ApiError) return

  toast.error('操作失败,请稍后重试')
}
