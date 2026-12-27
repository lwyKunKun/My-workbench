import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, resolvePath } from '@/admin/compat/router'
import {
  Archive,
  BarChart3,
  Blocks,
  BookOpen,
  Brain,
  CalendarCheck,
  ChevronRight,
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
  SlidersHorizontal,
  Sparkles,
  Terminal,
  TerminalSquare,
  TrendingUp,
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
import {
  applyHidden,
  applyOrder,
  loadPrefs,
  savePrefs,
  type WsSidebarPrefs,
} from '@/admin/pw-lib/workspace-sidebar-prefs'
import { WorkspaceSidebarCustomizeDialog } from './workspace-sidebar-customize-dialog'

/** 侧栏入口（id 约定：页面 = to 路径；工具抽屉 = tool:*） */
interface WsItem {
  id: string
  title: string
  description: string
  icon: React.ElementType
  /** 页面入口（Link 跳转） */
  to?: string
  /** 工具抽屉入口 */
  tool?: WorkspaceTool
  shortcut?: string
}

interface WsGroup {
  id: string
  label: string
  items: WsItem[]
}

/** 工作台侧栏分组（默认结构；用户可在本机偏好里隐藏/组内排序/折叠） */
const GROUPS: WsGroup[] = [
  {
    id: 'daily',
    label: '日常',
    items: [
      { id: '/today', to: '/today', title: '今日', description: '今日概览与最近动态', icon: CalendarCheck },
      { id: '/tasks', to: '/tasks', title: '待办', description: '任务管理与到期提醒', icon: ListTodo },
      { id: '/flash', to: '/flash', title: '闪念', description: '碎片灵感速记流', icon: Zap, shortcut: '⌘⇧F' },
      { id: '/notes', to: '/notes', title: '笔记', description: '结构化长文沉淀', icon: FileText },
    ],
  },
  {
    id: 'knowledge',
    label: '知识',
    items: [
      { id: '/mindmaps', to: '/mindmaps', title: '思维导图', description: '高专注度查看与复习', icon: Network },
      { id: '/knowledge/wiki', to: '/knowledge/wiki', title: '个人 Wiki', description: '知识目录与入库检索', icon: Brain },
      { id: 'tool:kb', tool: 'kb', title: '知识库空间与文档', description: '浏览空间、入库文档', icon: Library },
      { id: 'tool:prompt', tool: 'prompt', title: '提示词库', description: '挑选并插入提示词', icon: TerminalSquare },
      { id: 'tool:dev', tool: 'dev', title: '开发模板 / 工具收藏', description: '模板与 AI 工具资源', icon: Blocks },
    ],
  },
  {
    id: 'life',
    label: '项目与生活',
    items: [
      { id: '/repos', to: '/repos', title: 'GitHub 项目', description: '收藏仓库与 README 归档', icon: FolderGit2 },
      { id: '/life/property-fees', to: '/life/property-fees', title: '物业费档案', description: '发票归档与浏览', icon: Receipt },
      { id: '/life/reading', to: '/life/reading', title: '阅读', description: '书架与阅读进度', icon: BookOpen },
    ],
  },
  {
    id: 'invest',
    label: '投资',
    items: [
      { id: '/stock', to: '/stock', title: '行情看板', description: '行情 · 估值 · 资金流 · 概念', icon: TrendingUp },
      { id: '/stock/data', to: '/stock/data', title: '全维度数据', description: '十二章全景数据（零 token）', icon: BarChart3 },
      { id: '/stock/report', to: '/stock/report', title: 'AI 报告', description: 'AI 分章点评与综合评估', icon: Sparkles },
      { id: '/stock/archive', to: '/stock/archive', title: '报告归档', description: '历史报告筛选与回看', icon: Archive },
    ],
  },
  {
    id: 'system',
    label: '系统',
    items: [
      { id: '/dashboard', to: '/dashboard', title: '控制台', description: '服务器与运行状态', icon: Gauge },
      { id: '/vault', to: '/vault', title: '密码箱', description: '加密凭证与 API Key', icon: KeyRound },
    ],
  },
]

/**
 * 工作台侧栏:清空上下文、全局搜索、分组入口与后台入口。
 * 分组可折叠、项可隐藏/组内排序——本机偏好（localStorage，按登录用户隔离），不做后台配置。
 */
export function WorkspaceSidebar() {
  const navigate = useNavigate()
  const pathname = useLocation().pathname
  const { setOpenMobile } = useSidebar()
  const { setOpen: setSearchOpen } = useSearch()
  const user = useAuthStore((s) => s.auth.user)
  const clearContext = useWorkspaceStore((s) => s.workspace.clearContext)
  const openTool = useWorkspaceStore((s) => s.workspace.openTool)

  const username = user?.username
  const [prefs, setPrefs] = useState<WsSidebarPrefs>(() =>
    loadPrefs(user?.username)
  )
  const [customizeOpen, setCustomizeOpen] = useState(false)

  // 登录用户变化时重新加载该用户的本机偏好
  useEffect(() => {
    setPrefs(loadPrefs(username))
  }, [username])

  const persist = useCallback(
    (next: WsSidebarPrefs) => {
      setPrefs(next)
      savePrefs(next, username)
    },
    [username]
  )

  const handleClearContext = () => {
    clearContext()
    setOpenMobile(false)
    void navigate({ to: '/admin' })
  }

  const isActiveLink = (to: string) => {
    const target = resolvePath(to)
    const matches = (t: string) => pathname === t || pathname.startsWith(`${t}/`)
    if (!matches(target)) return false
    // 存在更精确（更长）的菜单前缀命中时只高亮最精确项，避免 /stock 与 /stock/data 同时高亮
    const best = GROUPS.flatMap((g) => g.items)
      .map((i) => (i.to ? resolvePath(i.to) : ''))
      .filter((t) => t && matches(t))
      .reduce((a, b) => (b.length > a.length ? b : a), '')
    return target === best
  }

  const toggleCollapsed = (groupId: string) => {
    const collapsed = prefs.collapsed.includes(groupId)
      ? prefs.collapsed.filter((g) => g !== groupId)
      : [...prefs.collapsed, groupId]
    persist({ ...prefs, collapsed })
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
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='自定义侧栏'
              aria-label='自定义侧栏'
              onClick={() => setCustomizeOpen(true)}
              className='text-muted-foreground'
            >
              <SlidersHorizontal strokeWidth={1.75} />
              <span className='group-data-[collapsible=icon]:hidden'>自定义侧栏</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {GROUPS.map((group) => {
          const defaultIds = group.items.map((i) => i.id)
          const visibleIds = applyHidden(
            applyOrder(defaultIds, prefs.order[group.id]),
            prefs.hidden
          )
          if (visibleIds.length === 0) return null
          const collapsed = prefs.collapsed.includes(group.id)
          return (
            <SidebarGroup key={group.id}>
              <SidebarGroupLabel
                className='flex w-full cursor-pointer select-none items-center gap-1'
                role='button'
                tabIndex={0}
                aria-expanded={!collapsed}
                aria-label={`${collapsed ? '展开' : '折叠'} ${group.label}`}
                onClick={() => toggleCollapsed(group.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    toggleCollapsed(group.id)
                  }
                }}
              >
                <ChevronRight
                  className='size-3 transition-transform duration-200'
                  style={{ transform: collapsed ? undefined : 'rotate(90deg)' }}
                />
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                {!collapsed && (
                  <SidebarMenu>
                    {visibleIds.map((id) => {
                      const item = group.items.find((i) => i.id === id)
                      if (!item) return null
                      const Icon = item.icon
                      const active = item.to ? isActiveLink(item.to) : false
                      return (
                        <SidebarMenuItem key={id}>
                          <SidebarMenuButton
                            asChild={!!item.to}
                            isActive={active}
                            tooltip={item.shortcut ? `${item.title} (${item.shortcut})` : item.title}
                            aria-label={item.title}
                            onClick={
                              item.tool
                                ? () => {
                                    openTool(item.tool!)
                                    setOpenMobile(false)
                                  }
                                : undefined
                            }
                            className='group/menu-btn h-auto items-start py-2'
                          >
                            {item.to ? (
                              <Link to={item.to} onClick={() => setOpenMobile(false)}>
                                <Icon
                                  className='mt-0.5 group-data-[collapsible=icon]:mt-0'
                                  strokeWidth={1.75}
                                />
                                <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
                                  <span className='truncate'>{item.title}</span>
                                  <span className='truncate text-[11px] font-normal text-muted-foreground group-data-[active=true]/menu-btn:text-sidebar-primary-foreground/80'>
                                    {item.description}
                                  </span>
                                </span>
                                {item.shortcut && (
                                  <kbd className='ms-auto hidden self-center rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden lg:inline'>
                                    {item.shortcut}
                                  </kbd>
                                )}
                              </Link>
                            ) : (
                              <>
                                <Icon
                                  className='mt-0.5 group-data-[collapsible=icon]:mt-0'
                                  strokeWidth={1.75}
                                />
                                <span className='grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden'>
                                  <span className='truncate'>{item.title}</span>
                                  <span className='truncate text-[11px] font-normal text-muted-foreground group-data-[active=true]/menu-btn:text-sidebar-primary-foreground/80'>
                                    {item.description}
                                  </span>
                                </span>
                              </>
                            )}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )
                    })}
                  </SidebarMenu>
                )}
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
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

      <WorkspaceSidebarCustomizeDialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        groups={GROUPS.map((g) => ({
          id: g.id,
          label: g.label,
          items: g.items.map((i) => ({ id: i.id, title: i.title, description: i.description })),
        }))}
        hidden={prefs.hidden}
        order={prefs.order}
        collapsed={prefs.collapsed}
        username={username}
        onChange={(next) => setPrefs((prev) => ({ ...prev, ...next }))}
        onReset={() => {
          setPrefs({ hidden: [], order: {}, collapsed: [] })
          savePrefs({ hidden: [], order: {}, collapsed: [] }, username)
        }}
      />
    </Sidebar>
  )
}
