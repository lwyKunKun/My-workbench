import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** 后台品牌标题：点击回到管理后台默认首页（控制台） */
export function AppTitle({ className }: { className?: string }) {
  return (
    <Link
      to="/admin/dashboard"
      className={cn(
        'flex items-center gap-2 px-2 py-1.5 text-sm font-semibold tracking-tight text-sidebar-foreground',
        className
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground text-xs font-bold">
        W
      </span>
      <span className="group-data-[collapsible=icon]:hidden">工作台 Admin</span>
    </Link>
  )
}
