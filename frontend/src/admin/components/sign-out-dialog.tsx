import { useNavigate, useLocation } from '@/admin/compat/router'
import { logout } from '@/admin/pw-api/auth'
import { useAuthStore } from '@/admin/compat/auth-store'
import { useNoticeStore } from '@/admin/stores/notice-store'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'

interface SignOutDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SignOutDialog({ open, onOpenChange }: SignOutDialogProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { auth } = useAuthStore()

  const handleSignOut = async () => {
    // 服务端注销失败也照样清理本地登录态
    try {
      await logout()
    } catch {
      // 拦截器已 toast
    }
    useNoticeStore.getState().notice.clear()
    auth.reset()
    // Preserve current location for redirect after sign-in
    const currentPath = location.href
    navigate({
      to: '/sign-in',
      search: { redirect: currentPath },
      replace: true,
    })
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title='退出登录'
      desc='确定要退出当前账号吗?退出后需要重新登录。'
      confirmText='退出'
      cancelBtnText='取消'
      destructive
      handleConfirm={handleSignOut}
      className='sm:max-w-sm'
    />
  )
}
