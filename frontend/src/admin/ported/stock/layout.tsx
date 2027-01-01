import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Outlet, resolvePath, useLocation, useNavigate } from '@/admin/compat/router'
import { Archive, BarChart3 } from 'lucide-react'
import { Header } from '@/admin/components/layout/header'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { Search } from '@/admin/components/search'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { getDatasourceSyncOverview } from '@/admin/pw-api/stock-datasource-sync'
import { DatasourceSyncDialog } from '@/admin/ported/stock/components/datasource-sync-dialog'
import { cn } from '@/admin/pw-lib/utils'

/** A股数据看板的分区导航：与 /astock 子路由一一对应，URL 直跳自动高亮归属分区 */
const SECTIONS = [
  { path: '/astock/data', label: '全维度数据', desc: '十二章全景采集（零 token）', icon: BarChart3 },
  { path: '/astock/archive', label: '报告归档', desc: 'AI 点评报告筛选与回看', icon: Archive },
]

/**
 * 个股工作台布局：顶部通栏工具栏（吸顶常驻）+ 上游数据源同步提示条 + 左侧竖排分区导航 + 右侧内容区（Outlet）。
 * 访问 /astock 时自动改道 /astock/data（带 ?code= 深链则转 /stock/data/{code}，
 * 由全维度页在进入后自动发起采集）。
 */
export function StockLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const [syncOpen, setSyncOpen] = useState(false)
  const indexPath = resolvePath('/astock')
  const isIndex = location.pathname === indexPath

  // 数据源同步状态：10 分钟轮询一次，有更新/健康异常时顶部提示条常驻
  const syncQuery = useQuery({
    queryKey: ['stockDatasourceSync'],
    queryFn: getDatasourceSyncOverview,
    refetchInterval: 600_000,
    staleTime: 300_000,
    retry: false,
  })
  const sync = syncQuery.data

  useEffect(() => {
    if (!isIndex) return
    const qcode = (new URLSearchParams(location.search).get('code') || '').trim()
    navigate({
      to: qcode ? `/astock/data/${encodeURIComponent(qcode)}` : '/astock/data',
      replace: true,
    })
  }, [isIndex, location.search, navigate])

  // 最长前缀命中：/astock/archive/xxx 归「报告归档」而非其余分区
  const active = useMemo(() => {
    const hits = SECTIONS.map((s) => ({ ...s, target: resolvePath(s.path) })).filter(
      (s) => location.pathname === s.target || location.pathname.startsWith(`${s.target}/`)
    )
    if (hits.length === 0) return SECTIONS[0].path
    return hits.reduce((a, b) => (b.target.length > a.target.length ? b : a)).path
  }, [location.pathname])

  if (isIndex) return null

  const showUpdate = sync?.updateAvailable === true
  const unhealthy = sync?.health?.unhealthyNames ?? []
  const showHealth = unhealthy.length > 0

  return (
    <>
      {/* 顶部工具栏通栏吸顶，始终横贯内容区最上方 */}
      <Header fixed className='bg-background/95'>
        <Search className='me-auto' />
        <NoticeBell />
        <ThemeSwitch />
      </Header>
      {(showUpdate || showHealth) && (
        <div className='space-y-2 px-4 pt-4'>
          {showUpdate && (
            <button
              type='button'
              onClick={() => setSyncOpen(true)}
              className='flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-start text-xs text-amber-800 transition-colors hover:bg-amber-100/70 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/50'
            >
              <span>
                上游数据源有更新：
                {sync?.baseVersion || '-'} → <span className='font-semibold'>{sync?.lastSeenVersion || '-'}</span>
                ，看板数据源可能需要移植同步。
              </span>
              <span className='shrink-0 font-medium underline underline-offset-2'>查看详情</span>
            </button>
          )}
          {showHealth && (
            <button
              type='button'
              onClick={() => setSyncOpen(true)}
              className='flex w-full items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-start text-xs text-red-700 transition-colors hover:bg-red-100/70 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/50'
            >
              <span>
                数据源健康告警：{unhealthy.join('、')} 探活异常，看板数据可能不可用。
              </span>
              <span className='shrink-0 font-medium underline underline-offset-2'>查看详情</span>
            </button>
          )}
        </div>
      )}
      <div className='flex w-full flex-row items-start'>
        <nav
          aria-label='A股数据看板分区'
          className='sticky top-16 flex w-36 shrink-0 self-start flex-col gap-1 px-2 py-6 sm:w-44'
        >
          {SECTIONS.map((s) => {
            const Icon = s.icon
            const isActive = active === s.path
            return (
              <button
                key={s.path}
                type='button'
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigate(s.path)}
                className={cn(
                  'flex items-start gap-2 rounded-md px-2.5 py-2 text-left transition-colors',
                  isActive
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Icon className='mt-0.5 size-4 shrink-0' />
                <span className='min-w-0'>
                  <span className='block text-sm leading-tight'>{s.label}</span>
                  <span className='mt-0.5 block text-[11px] leading-tight text-muted-foreground/80'>
                    {s.desc}
                  </span>
                </span>
              </button>
            )
          })}
        </nav>
        <div className='min-w-0 flex-1'>
          <Outlet />
        </div>
      </div>
      <DatasourceSyncDialog open={syncOpen} onOpenChange={setSyncOpen} />
    </>
  )
}
