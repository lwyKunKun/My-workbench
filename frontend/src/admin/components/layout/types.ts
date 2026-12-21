/** 侧栏导航类型（不依赖 TanStack Router） */
export type NavLink = {
  title: string
  url: string
  icon?: React.ComponentType<{ className?: string }>
  badge?: string
}

export type NavCollapsible = {
  title: string
  icon?: React.ComponentType<{ className?: string }>
  items: NavLink[]
  badge?: string
}

export type NavItem = NavLink | NavCollapsible

export type NavGroup = {
  title: string
  items: NavItem[]
}

export type SidebarData = {
  user: {
    name: string
    email?: string
    avatar?: string
  }
  navGroups: NavGroup[]
}

export function isNavCollapsible(item: NavItem): item is NavCollapsible {
  return 'items' in item && Array.isArray((item as NavCollapsible).items)
}
