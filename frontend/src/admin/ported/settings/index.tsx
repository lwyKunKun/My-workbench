import { Outlet } from '@/admin/compat/router'
import { Monitor, Bell, Palette, UserCog } from 'lucide-react'
import { Separator } from '@/admin/components/ui/separator'
import { ConfigDrawer } from '@/admin/components/config-drawer'
import { Header } from '@/admin/components/layout/header'
import { Main } from '@/admin/components/layout/main'
import { Search } from '@/admin/components/search'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { SidebarNav } from './components/sidebar-nav'

const sidebarNavItems = [
  {
    title: '个人信息',
    href: '/settings',
    icon: <UserCog size={18} />,
  },
  {
    title: '外观',
    href: '/settings/appearance',
    icon: <Palette size={18} />,
  },
  {
    title: '通知偏好',
    href: '/settings/notifications',
    icon: <Bell size={18} />,
  },
  {
    title: '显示',
    href: '/settings/display',
    icon: <Monitor size={18} />,
  },
]

export function Settings() {
  return (
    <>
      <Header>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
      </Header>

      <Main fixed>
        <div className='space-y-0.5'>
          <h1 className='text-2xl font-bold tracking-tight md:text-3xl'>
            设置
          </h1>
          <p className='text-muted-foreground'>管理个人信息与界面偏好。</p>
        </div>
        <Separator className='my-4 lg:my-6' />
        <div className='flex flex-1 flex-col space-y-2 overflow-hidden md:space-y-2 lg:flex-row lg:space-y-0 lg:space-x-12'>
          <aside className='top-0 lg:sticky lg:w-1/5'>
            <SidebarNav items={sidebarNavItems} />
          </aside>
          <div className='flex w-full overflow-y-hidden p-1'>
            <Outlet />
          </div>
        </div>
      </Main>
    </>
  )
}
