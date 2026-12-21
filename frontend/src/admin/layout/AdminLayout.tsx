import { useEffect, useMemo, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Menu,
  BookOpen,
  Megaphone,
  FolderOpen,
  HardDrive,
  Server,
  Database,
  Timer,
  ScrollText,
  Activity,
} from 'lucide-react'
import { SidebarInset, SidebarProvider } from '@/admin/components/ui/sidebar'
import { TooltipProvider } from '@/admin/components/ui/tooltip'
import { Toaster } from '@/admin/components/ui/sonner'
import { AppSidebar } from '@/admin/components/layout/app-sidebar'
import { useWebSocket } from '@/admin/hooks/use-websocket'
import {
  adminGetInfo,
  adminGetRouters,
  getAdminToken,
  type RouterVo,
} from '@/admin/api/client'
import type { NavGroup, NavItem, SidebarData } from '@/admin/components/layout/types'
import '../styles/admin.css'

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  系统管理: LayoutDashboard,
  用户管理: Users,
  菜单管理: Menu,
  字典管理: BookOpen,
  通知公告: Megaphone,
  文件管理: FolderOpen,
  对象存储: HardDrive,
  系统监控: Activity,
  服务监控: Server,
  缓存监控: Database,
  数据库监控: Database,
  登录日志: ScrollText,
  操作日志: ScrollText,
  系统工具: Timer,
  定时任务: Timer,
  日志管理: ScrollText,
}

function joinAdminPath(parent: string, child: string): string {
  if (!child) return parent
  if (child.startsWith('/')) {
    return child.startsWith('/admin') ? child : `/admin${child}`.replace(/\/+/g, '/')
  }
  const base = parent.replace(/\/$/, '')
  return `${base}/${child}`.replace(/\/+/g, '/')
}

/** getRouters → shadcn 侧栏 NavGroup */
function routersToNavGroups(routers: RouterVo[]): NavGroup[] {
  const groups: NavGroup[] = []

  function toItems(nodes: RouterVo[], parentPath: string): NavItem[] {
    const items: NavItem[] = []
    for (const n of nodes) {
      if (n.hidden) continue
      const title = n.meta?.title || n.name || n.path
      const path = joinAdminPath(parentPath, n.path || '')
      const icon = ICON_MAP[title]
      if (n.children && n.children.length > 0) {
        // 若子级还有 children（三级），压成叶子
        const leaves: { title: string; url: string }[] = []
        const walk = (list: RouterVo[], base: string) => {
          for (const c of list) {
            if (c.hidden) continue
            const t = c.meta?.title || c.name || c.path
            const p = joinAdminPath(base, c.path || '')
            if (c.children?.length) walk(c.children, p)
            else leaves.push({ title: t, url: p.startsWith('/admin') ? p : joinAdminPath('/admin', p) })
          }
        }
        walk(n.children, path)
        if (leaves.length === 1 && leaves[0].title === title) {
          items.push({ title, url: leaves[0].url, icon })
        } else if (leaves.length > 0) {
          items.push({
            title,
            icon,
            items: leaves.map((l) => ({ title: l.title, url: l.url, icon: ICON_MAP[l.title] })),
          })
        }
      } else {
        const url = path.startsWith('/admin') ? path : joinAdminPath('/admin', path)
        items.push({ title, url, icon })
      }
    }
    return items
  }

  for (const r of routers) {
    if (r.hidden) continue
    const title = r.meta?.title || r.name || r.path
    const base = joinAdminPath('/admin', r.path || '')
    const items = r.children?.length
      ? toItems(r.children, base)
      : [{ title, url: base, icon: ICON_MAP[title] }]
    groups.push({ title, items })
  }
  return groups
}

/**
 * 管理后台布局 —— 对齐 personal-work / shadcn-admin：
 * SidebarProvider + inset Sidebar + Header/Main 内容区。
 */
export default function AdminLayout() {
  const nav = useNavigate()
  // 站内信 WebSocket：登录后连接，公告推送弹 toast + 铃铛未读
  useWebSocket()
  const [userName, setUserName] = useState('管理员')
  const [routers, setRouters] = useState<RouterVo[]>([])
  const [err, setErr] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!getAdminToken()) {
      nav('/admin/login', { replace: true })
      return
    }
    Promise.all([adminGetInfo(), adminGetRouters()])
      .then(([info, rts]) => {
        setUserName(info.user.nickname || info.user.username)
        setRouters(rts)
        setReady(true)
      })
      .catch((e) => {
        setErr(String(e))
        setReady(true)
      })
  }, [nav])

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
      <SidebarProvider
        defaultOpen
        style={{ '--sidebar-width': '16rem' } as React.CSSProperties}
      >
        <AppSidebar data={sidebarData} />
        <SidebarInset className="min-h-svh min-w-0 flex-1 @container/content">
          {err && (
            <div className="m-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {err}
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col text-foreground">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
      <Toaster richColors position="bottom-right" duration={5000} />
      </TooltipProvider>
    </div>
  )
}
