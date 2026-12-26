import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { adminGetRouters, type RouterVo } from '@/admin/api/client'
import { menuIcon } from '@/admin/components/layout/menu-icons'
import type { NavGroup, NavItem, SidebarData } from '@/admin/components/layout/types'

/** 拼接父子路由路径，子路径以 / 开头视为绝对（统一落到 /admin 下） */
function joinAdminPath(parent: string, child: string): string {
  if (!child) return parent
  if (child.startsWith('/')) {
    return child.startsWith('/admin') ? child : `/admin${child}`.replace(/\/+/g, '/')
  }
  const base = parent.replace(/\/$/, '')
  return `${base}/${child}`.replace(/\/+/g, '/')
}

/** getRouters → shadcn 侧栏 NavGroup（与侧栏渲染共用一份逻辑） */
export function routersToNavGroups(routers: RouterVo[]): NavGroup[] {
  const groups: NavGroup[] = []

  function toItems(nodes: RouterVo[], parentPath: string): NavItem[] {
    const items: NavItem[] = []
    for (const n of nodes) {
      if (n.hidden) continue
      const title = n.meta?.title || n.name || n.path
      const path = joinAdminPath(parentPath, n.path || '')
      const icon = menuIcon(n.meta?.icon, title)
      if (n.children && n.children.length > 0) {
        const leaves: { title: string; url: string; icon?: NavItem['icon'] }[] = []
        const walk = (list: RouterVo[], base: string) => {
          for (const c of list) {
            if (c.hidden) continue
            const t = c.meta?.title || c.name || c.path
            const p = joinAdminPath(base, c.path || '')
            if (c.children?.length) walk(c.children, p)
            else
              leaves.push({
                title: t,
                url: p.startsWith('/admin') ? p : joinAdminPath('/admin', p),
                icon: menuIcon(c.meta?.icon, t),
              })
          }
        }
        walk(n.children, path)
        if (leaves.length === 1 && leaves[0].title === title) {
          items.push({ title, url: leaves[0].url, icon })
        } else if (leaves.length > 0) {
          items.push({
            title,
            icon,
            items: leaves.map((l) => ({ title: l.title, url: l.url, icon: l.icon })),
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
      : [{ title, url: base, icon: menuIcon(r.meta?.icon, title) }]
    groups.push({ title, items })
  }
  return groups
}

/**
 * ⌘K 命令面板数据源：导航由 /getRouters 动态下发，用户信息来自登录态。
 */
export function useSidebarData(): SidebarData {
  const user = useAuthStoreUser()
  const { data: routers } = useQuery({
    queryKey: ['admin-routers'],
    queryFn: adminGetRouters,
    staleTime: 5 * 60 * 1000,
  })

  const navGroups = useMemo(
    () => (routers ? routersToNavGroups(routers) : []),
    [routers]
  )

  return {
    user: { name: user ?? '管理员', email: 'admin' },
    navGroups,
  }
}

import { useAuthStore } from '@/admin/compat/auth-store'
function useAuthStoreUser(): string {
  return useAuthStore((s) => s.auth.user?.nickname ?? '') || '管理员'
}
