import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/admin/components/ui/sidebar'
import { AppTitle } from './app-title'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import type { SidebarData } from './types'

export function AppSidebar({ data }: { data: SidebarData }) {
  const groups = data.navGroups.filter((g) => g.items.length > 0)
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="gap-1 p-2">
        <AppTitle />
      </SidebarHeader>
      <SidebarContent className="gap-0.5 px-0 py-1">
        {groups.length === 0 ? (
          <div className="px-3 py-2 text-xs text-sidebar-foreground/70">
            暂无菜单（检查 getRouters / 权限）
          </div>
        ) : (
          groups.map((g) => <NavGroup key={g.title} title={g.title} items={g.items} />)
        )}
      </SidebarContent>
      <SidebarFooter className="gap-1 p-2">
        <NavUser user={data.user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
