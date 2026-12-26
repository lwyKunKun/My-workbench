import { Outlet } from '@/admin/compat/router'
import { Monitor, Bell, Palette, UserCog } from 'lucide-react'
import { PageShell } from '@/admin/components/layout/page-shell'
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
    <PageShell
      title='偏好设置'
      description='管理个人信息与界面偏好。'
      contentClassName='max-w-5xl'
    >
      <div className='flex flex-1 flex-col space-y-2 md:space-y-2 lg:flex-row lg:space-y-0 lg:space-x-12'>
        <aside className='top-0 lg:sticky lg:w-1/5'>
          <SidebarNav items={sidebarNavItems} />
        </aside>
        <div className='flex w-full p-1'>
          <Outlet />
        </div>
      </div>
    </PageShell>
  )
}
