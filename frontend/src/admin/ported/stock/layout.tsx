import { useEffect, useMemo } from 'react'
import { Outlet, resolvePath, useLocation, useNavigate } from '@/admin/compat/router'
import { Archive, BarChart3 } from 'lucide-react'
import { Header } from '@/admin/components/layout/header'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { Search } from '@/admin/components/search'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { cn } from '@/admin/pw-lib/utils'

/** A股数据看板的分区导航：与 /stock 子路由一一对应，URL 直跳自动高亮归属分区 */
const SECTIONS = [
  { path: '/stock/data', label: '全维度数据', desc: '十二章全景采集（零 token）', icon: BarChart3 },
  { path: '/stock/archive', label: '报告归档', desc: 'AI 点评报告筛选与回看', icon: Archive },
]

/**
 * 个股工作台布局：顶部通栏工具栏（吸顶常驻）+ 左侧竖排分区导航 + 右侧内容区（Outlet）。
 * 访问 /stock 时自动改道 /stock/data（带 ?code= 深链则转 /stock/data/{code}，
 * 由全维度页在进入后自动发起采集）。
 */
export function StockLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const indexPath = resolvePath('/stock')
  const isIndex = location.pathname === indexPath

  useEffect(() => {
    if (!isIndex) return
    const qcode = (new URLSearchParams(location.search).get('code') || '').trim()
    navigate({
      to: qcode ? `/stock/data/${encodeURIComponent(qcode)}` : '/stock/data',
      replace: true,
    })
  }, [isIndex, location.search, navigate])

  // 最长前缀命中：/stock/archive/xxx 归「报告归档」而非其余分区
  const active = useMemo(() => {
    const hits = SECTIONS.map((s) => ({ ...s, target: resolvePath(s.path) })).filter(
      (s) => location.pathname === s.target || location.pathname.startsWith(`${s.target}/`)
    )
    if (hits.length === 0) return SECTIONS[0].path
    return hits.reduce((a, b) => (b.target.length > a.target.length ? b : a)).path
  }, [location.pathname])

  if (isIndex) return null

  return (
    <>
      {/* 顶部工具栏通栏吸顶，始终横贯内容区最上方 */}
      <Header fixed className='bg-background/95'>
        <Search className='me-auto' />
        <NoticeBell />
        <ThemeSwitch />
      </Header>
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
        <div className='flex min-w-0 flex-1 flex-col'>
          <Outlet />
        </div>
      </div>
    </>
  )
}
