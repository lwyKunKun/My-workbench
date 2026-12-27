import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/admin/components/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/admin/components/ui/sidebar'
import {
  isNavCollapsible,
  type NavCollapsible,
  type NavGroup as NavGroupProps,
  type NavItem,
  type NavLink,
} from './types'

const GROUP_OPEN_KEY = 'wb_admin_nav_group_open'

function readGroupOpenMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(GROUP_OPEN_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, boolean>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeGroupOpenMap(map: Record<string, boolean>) {
  try {
    localStorage.setItem(GROUP_OPEN_KEY, JSON.stringify(map))
  } catch {
    /* ignore */
  }
}

function itemMatchesPath(item: NavItem, pathname: string): boolean {
  if (isNavCollapsible(item)) {
    return item.items.some((i) => navItemActive(pathname, i.url))
  }
  return navItemActive(pathname, item.url)
}

/**
 * 菜单高亮判定。/admin 是工作台索引项（其余工作台路径都以其为前缀），
 * 必须精确匹配，否则进任何后台页面「AI 工作台」都会误亮。
 */
function navItemActive(pathname: string, url: string): boolean {
  if (url === '/admin') return pathname === '/admin'
  return pathname === url || pathname.startsWith(url + '/')
}

function groupMatchesPath(items: NavItem[], pathname: string): boolean {
  return items.some((it) => itemMatchesPath(it, pathname))
}

/**
 * 侧栏目录分组：紧凑行高；标题可收起；记忆偏好；当前路由所在目录自动展开。
 */
export function NavGroup({ title, items }: NavGroupProps) {
  const { pathname } = useLocation()
  const activeInGroup = useMemo(
    () => groupMatchesPath(items, pathname),
    [items, pathname]
  )

  const [open, setOpen] = useState(() => {
    const saved = readGroupOpenMap()[title]
    if (typeof saved === 'boolean') return saved
    return true
  })

  useEffect(() => {
    if (activeInGroup) setOpen(true)
  }, [activeInGroup, pathname])

  function onOpenChange(next: boolean) {
    setOpen(next)
    const map = readGroupOpenMap()
    map[title] = next
    writeGroupOpenMap(map)
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      className="group/nav-group w-full"
    >
      <SidebarGroup className="p-0 px-1.5 py-0">
        <SidebarGroupLabel asChild className="h-7 px-2 text-[11px]">
          <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-1 rounded-md outline-none ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 data-[state=open]:bg-transparent [&[data-state=open]>svg]:rotate-90">
            <span className="truncate font-medium tracking-wide">{title}</span>
            <ChevronRight className="ms-auto size-3 shrink-0 opacity-50 transition-transform duration-200" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent className="CollapsibleContent overflow-hidden data-[state=closed]:animate-none">
          <SidebarMenu className="gap-0.5 pb-0.5">
            {items.map((item) => {
              if (isNavCollapsible(item)) {
                return (
                  <NavGroupCollapsible
                    key={item.title}
                    item={item}
                    pathname={pathname}
                  />
                )
              }
              return (
                <SidebarMenuLink key={item.title} item={item} pathname={pathname} />
              )
            })}
          </SidebarMenu>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  )
}

function SidebarMenuLink({ item, pathname }: { item: NavLink; pathname: string }) {
  const active = navItemActive(pathname, item.url)
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.title} size="sm">
        <Link to={item.url}>
          {item.icon && <item.icon />}
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function NavGroupCollapsible({
  item,
  pathname,
}: {
  item: NavCollapsible
  pathname: string
}) {
  const active = item.items.some((i) => navItemActive(pathname, i.url))
  const [open, setOpen] = useState(active)

  useEffect(() => {
    if (active) setOpen(true)
  }, [active, pathname])

  return (
    <SidebarMenuItem>
      <Collapsible open={open} onOpenChange={setOpen} className="group/collapsible w-full">
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={item.title} isActive={active && !open} size="sm">
            {item.icon && <item.icon />}
            <span>{item.title}</span>
            <ChevronRight className="ms-auto size-3.5 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent className="CollapsibleContent overflow-hidden">
          <SidebarMenuSub className="mx-2 my-0.5 gap-0.5 py-0">
            {item.items.map((sub) => {
              const subActive = navItemActive(pathname, sub.url)
              return (
                <SidebarMenuSubItem key={sub.title}>
                  <SidebarMenuSubButton asChild isActive={subActive} size="sm">
                    <Link to={sub.url}>
                      {sub.icon && <sub.icon />}
                      <span>{sub.title}</span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              )
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  )
}
