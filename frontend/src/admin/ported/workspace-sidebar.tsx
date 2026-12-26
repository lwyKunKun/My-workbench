import { Link, useLocation, useNavigate, resolvePath } from '@/admin/compat/router'
import {
  Blocks,
  BookOpen,
  Brain,
  CalendarCheck,
  FileText,
  FolderGit2,
  Gauge,
  KeyRound,
  Library,
  ListTodo,
  Network,
  Receipt,
  RotateCcw,
  Search,
  Terminal,
  TerminalSquare,
  Zap,
} from 'lucide-react'
import { useAuthStore } from '@/admin/compat/auth-store'
import { type WorkspaceTool, useWorkspaceStore } from '@/admin/compat/workspace-store'
import { useSearch } from '@/admin/context/search-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/admin/components/ui/sidebar'
import { NavUser } from '@/admin/components/layout/nav-user'

const workspaceTools: Array<{
  id: WorkspaceTool
  title: string
  description: string
  icon: React.ElementType
}> = [
  {
    id: 'kb',
    title: '知识库空间与文档',
    description: '浏览空间、入库文档',
    icon: Library,
  },
  {
    id: 'prompt',
    title: '提示词库',
    description: '挑选并插入提示词',
    icon: TerminalSquare,
  },
  {
    id: 'dev',
    title: '开发模板 / 工具收藏',
    description: '模板与 AI 工具资源',
    icon: Blocks,
  },
]

/** 一级页面入口(今日/待办/闪念/笔记/思维导图/GitHub 项目,路由跳转,与工具抽屉并列置顶) */
const pageLinks: Array<{
  to: string
  title: string
  description: string
  icon: React.ElementType
  shortcut?: string
}> = [
  {
    to: '/today',
    title: '今日',
    description: '今日概览与最近动态',
    icon: CalendarCheck,
  },
  {
    to: '/tasks',
    title: '待办',
    description: '任务管理与到期提醒',
    icon: ListTodo,
  },
  {
    to: '/flash',
    title: '闪念',
    description: '碎片灵感速记流',
    icon: Zap,
    shortcut: '⌘⇧F',
  },
  {
    to: '/notes',
    title: '笔记',
    description: '结构化长文沉淀',
    icon: FileText,
  },
  {
    to: '/mindmaps',
    title: '思维导图',
    description: '高专注度查看与复习',
    icon: Network,
  },
  {
    to: '/repos',
    title: 'GitHub 项目',
    description: '收藏仓库与 README 归档',
    icon: FolderGit2,
  },
  {
    to: '/dashboard',
    title: '控制台',
    description: '服务器与运行状态',
    icon: Gauge,
  },
  {
    to: '/life/property-fees',
    title: '物业费档案',
    description: '发票归档与浏览',
    icon: Receipt,
  },
  {
    to: '/life/reading',
    title: '阅读',
    description: '书架与阅读进度',
    icon: BookOpen,
  },
  {
    to: '/knowledge/wiki',
    title: '个人 Wiki',
    description: '知识目录与入库检索',
    icon: Brain,
  },
]

/** 密码箱一级页面入口(零知识加密,置于工作区工具组底部) */
const vaultLinks: Array<{
  to: '/vault'
  title: string
  description: string
  icon: React.ElementType
}> = [
  {
    to: '/vault',
    title: '密码箱',
    description: '加密凭证与 API Key',
    icon: KeyRound,
  },
]

/**
 * 工作台侧栏:清空上下文、全局搜索、工作区工具与后台入口。
 * 不展示低频运维菜单,避免和对话注意力竞争。
 */
export function WorkspaceSidebar() {
  const navigate = useNavigate()
  const pathname = useLocation().pathname
  const { setOpenMobile } = useSidebar()
  const { setOpen: setSearchOpen } = useSearch()
  const user = useAuthStore((s) => s.auth.user)
  const clearContext = useWorkspaceStore((s) => s.workspace.clearContext)
  const openTool = useWorkspaceStore((s) => s.workspace.openTool)

  const handleClearContext = () => {
    clearContext()
    setOpenMobile(false)
    void navigate({ to: '/admin' })
  }

  const isActiveLink = (to: string) => {
    const target = resolvePath(to)
    return pathname === target || pathname.startsWith(`${target}/`)
  }

  return (
    <Sidebar
      collapsible='icon'
      variant='sidebar'
      className='border-sidebar-border'
    >
      <SidebarHeader className='gap-3 border-b border-sidebar-border p-3 group-data-[collapsible=icon]:px-2'>
        <div className='flex items-center gap-2 group-data-[collapsible=icon]:justify-center'>
          <Link
            to='/admin'
            aria-label='My Workbench 工作台'
            className='flex min-w-0 items-center gap-2'
            onClick={() => setOpenMobile(false)}
          >
            <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'>
              <Terminal className='size-4' strokeWidth={1.75} />
            </span>
            <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
              <span className='truncate text-sm font-semibold text-foreground'>
                My Workbench
              </span>
              <span className='truncate text-[11px] text-muted-foreground'>
                AI 知识工作台
              </span>
            </span>
          </Link>
          <SidebarTrigger className='ms-auto text-muted-foreground max-md:scale-125 md:hidden' />
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='清空上下文 (⌘N)'
              aria-label='清空上下文'
              onClick={handleClearContext}
              className='h-9 justify-center gap-2 bg-sidebar-primary font-medium text-sidebar-primary-foreground shadow-none hover:bg-sidebar-primary/90 hover:text-sidebar-primary-foreground data-[active=true]:bg-sidebar-primary/90 data-[active=true]:text-sidebar-primary-foreground'
            >
              <RotateCcw strokeWidth={1.75} />
              <span className='group-data-[collapsible=icon]:hidden'>
                清空上下文
              </span>
              <kbd className='ms-auto hidden rounded border border-white/25 px-1.5 py-0.5 font-mono text-[10px] font-normal text-white/80 group-data-[collapsible=icon]:hidden lg:inline'>
                ⌘N
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='搜索或跳转 (⌘K)'
              aria-label='搜索或跳转'
              onClick={() => setSearchOpen(true)}
              className='text-muted-foreground'
            >
              <Search strokeWidth={1.75} />
              <span className='group-data-[collapsible=icon]:hidden'>
                搜索或跳转
              </span>
              <kbd className='ms-auto hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden lg:inline'>
                ⌘K
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className='text-[11px] font-medium tracking-wide text-muted-foreground'>
            工作区工具
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {pageLinks.map((link) => {
                const active = isActiveLink(link.to)
                return (
                  <SidebarMenuItem key={link.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={link.shortcut ? `${link.title} (${link.shortcut})` : link.title}
                      aria-label={link.title}
                      className='h-auto items-start py-2'
                    >
                      <Link to={link.to} onClick={() => setOpenMobile(false)}>
                        <link.icon
                          className='mt-0.5 group-data-[collapsible=icon]:mt-0'
                          strokeWidth={1.75}
                        />
                        <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
                          <span className='truncate'>{link.title}</span>
                          <span className='truncate text-[11px] font-normal text-muted-foreground'>
                            {link.description}
                          </span>
                        </span>
                        {link.shortcut && (
                          <kbd className='ms-auto hidden self-center rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden lg:inline'>
                            {link.shortcut}
                          </kbd>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
              {workspaceTools.map((tool) => (
                <SidebarMenuItem key={tool.id}>
                  <SidebarMenuButton
                    tooltip={tool.title}
                    aria-label={tool.title}
                    onClick={() => {
                      openTool(tool.id)
                      setOpenMobile(false)
                    }}
                    className='h-auto items-start py-2'
                  >
                    <tool.icon
                      className='mt-0.5 group-data-[collapsible=icon]:mt-0'
                      strokeWidth={1.75}
                    />
                    <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
                      <span className='truncate'>{tool.title}</span>
                      <span className='truncate text-[11px] font-normal text-muted-foreground'>
                        {tool.description}
                      </span>
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {vaultLinks.map((link) => {
                const active = isActiveLink(link.to)
                return (
                  <SidebarMenuItem key={link.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={link.title}
                      aria-label={link.title}
                      className='h-auto items-start py-2'
                    >
                      <Link to={link.to} onClick={() => setOpenMobile(false)}>
                        <link.icon
                          className='mt-0.5 group-data-[collapsible=icon]:mt-0'
                          strokeWidth={1.75}
                        />
                        <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
                          <span className='truncate'>{link.title}</span>
                          <span className='truncate text-[11px] font-normal text-muted-foreground'>
                            {link.description}
                          </span>
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className='gap-2 border-t border-sidebar-border p-2'>
        <NavUser
          user={{
            name: user?.nickname ?? '未登录',
            email: user?.username ?? '',
          }}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
