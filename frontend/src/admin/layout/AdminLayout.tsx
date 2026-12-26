import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Outlet, useNavigate } from 'react-router-dom'
import { SidebarInset, SidebarProvider } from '@/admin/components/ui/sidebar'
import { TooltipProvider } from '@/admin/components/ui/tooltip'
import { Toaster } from '@/admin/components/ui/sonner'
import { AppSidebar } from '@/admin/components/layout/app-sidebar'
import { SearchProvider } from '@/admin/context/search-provider'
import { useSessionBootstrap } from '@/admin/hooks/use-session-bootstrap'
import { useWebSocket } from '@/admin/hooks/use-websocket'
import {
  adminGetInfo,
  adminGetRouters,
  getAdminToken,
  type RouterVo,
} from '@/admin/api/client'
import { routersToNavGroups } from '@/admin/components/layout/data/sidebar-data'
import { cn } from '@/admin/pw-lib/utils'
import type { SidebarData } from '@/admin/components/layout/types'
import '../styles/admin.css'

/**
 * 管理后台布局 —— 对齐 personal-work / shadcn-admin：
 * SidebarProvider + inset Sidebar + Header/Main 内容区。
 */
export default function AdminLayout() {
  const nav = useNavigate()
  // 站内信 WebSocket：登录后连接，公告推送弹 toast + 铃铛未读
  useWebSocket()
  // 刷新后恢复登录用户信息（pw /getInfo 注水 auth-store + 未读提醒）
  useSessionBootstrap()
  const [err, setErr] = useState('')
  const routersQuery = useQuery({
    queryKey: ['routers'],
    queryFn: adminGetRouters,
    enabled: !!getAdminToken(),
  })
  const routers: RouterVo[] = useMemo(() => routersQuery.data ?? [], [routersQuery.data])
  // 用户信息走查询缓存：个人中心改昵称后 invalidate ['admin-user-info'] 即可刷新侧栏/头部显示
  const infoQuery = useQuery({
    queryKey: ['admin-user-info'],
    queryFn: adminGetInfo,
    enabled: !!getAdminToken(),
    retry: false,
    staleTime: 30_000,
  })
  const userName =
    infoQuery.data?.user.nickname || infoQuery.data?.user.username || '管理员'

  useEffect(() => {
    if (!getAdminToken()) {
      nav('/admin/login', { replace: true })
    }
  }, [nav])

  useEffect(() => {
    if (routersQuery.error) setErr(String(routersQuery.error))
  }, [routersQuery.error])

  const ready =
    (infoQuery.isSuccess || infoQuery.isError) &&
    (routersQuery.isSuccess || routersQuery.isError)

  const sidebarData: SidebarData = useMemo(
    () => ({
      user: { name: userName, email: 'admin' },
      navGroups: routersToNavGroups(routers),
    }),
    [userName, routers]
  )


  if (!ready) {
    return (
      <div className="admin-root flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        加载中…
      </div>
    )
  }

  return (
    <div className="admin-root">
      <TooltipProvider delayDuration={0}>
      <SearchProvider>
      <SidebarProvider
        defaultOpen
        style={{ '--sidebar-width': '16rem' } as React.CSSProperties}
      >
        <AppSidebar data={sidebarData} />
        <SidebarInset
          className={cn(
            '@container/content',
            'has-data-[layout=fixed]:h-svh',
            'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]'
          )}
        >
          {err && (
            <div className="m-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {err}
            </div>
          )}
          <Outlet />
        </SidebarInset>
      </SidebarProvider>
      <Toaster richColors position="bottom-right" duration={5000} />
      </SearchProvider>
      </TooltipProvider>
    </div>
  )
}
