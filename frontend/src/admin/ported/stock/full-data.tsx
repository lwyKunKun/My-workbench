import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from '@/admin/compat/router'
import { RefreshCw, Search, AlertTriangle, Loader2 } from 'lucide-react'
import {
  collectMarketData,
  fetchMarketDataStatus,
  fetchMarketFullData,
  type DataTaskStatus,
  type FullDataResponse,
} from '@/admin/pw-api/stock'
import { PageShell } from '@/admin/components/layout/page-shell'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'

/** 与桌面端 FullDataPanel 一致：这四章默认收起，避免表格过长撑爆首屏 */
const COLLAPSED_BY_DEFAULT = new Set([
  'ch4_finance',
  'ch5_chips',
  'ch9_notice',
  'appx_a_interaction',
])

/**
 * 全维度数据页（零 token）：自动发起采集 → 轮询状态 → 十二章数据表展示。
 * 当日已采集直接读缓存秒开；支持手动「重新采集」。
 */
export function StockFullDataPage() {
  const params = useParams<{ code?: string }>()
  const navigate = useNavigate()
  const routeCode = params.code ?? ''

  const [input, setInput] = useState(routeCode)
  const [activeCode, setActiveCode] = useState(routeCode)
  const [task, setTask] = useState<DataTaskStatus | null>(null)
  const [data, setData] = useState<FullDataResponse | null>(null)
  const [error, setError] = useState('')
  const [polling, setPolling] = useState(false)
  const [timedOut, setTimedOut] = useState(false)

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollStartRef = useRef(0)
  const cancelledRef = useRef(false)

  const stopPolling = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    setPolling(false)
  }, [])

  const loadData = useCallback(async (code: string) => {
    const d = await fetchMarketFullData(code)
    if (cancelledRef.current) return
    setData(d)
  }, [])

  const pollStatus = useCallback(async function loop(code: string) {
    if (cancelledRef.current) return
    if (Date.now() - pollStartRef.current > 10 * 60 * 1000) {
      setTimedOut(true)
      setPolling(false)
      return
    }
    try {
      const st = await fetchMarketDataStatus(code)
      if (cancelledRef.current) return
      setTask(st)
      if (st.status === 'done') {
        setPolling(false)
        await loadData(code)
        return
      }
      if (st.status === 'failed') {
        setPolling(false)
        setError(st.error || '数据采集失败')
        return
      }
    } catch (e) {
      if (!cancelledRef.current) {
        setError(e instanceof Error ? e.message : String(e))
      }
    }
    if (!cancelledRef.current) {
      timerRef.current = setTimeout(() => void loop(code), 2500)
    }
  }, [loadData])

  const startCollect = useCallback(async (code: string, refresh = false) => {
    stopPolling()
    setError('')
    setTimedOut(false)
    if (refresh) setData(null)
    if (!code) return
    try {
      const result = await collectMarketData(code, refresh)
      if (cancelledRef.current) return
      setTask(result)
      if (result.status === 'done' && result.cached) {
        await loadData(code)
      } else {
        setPolling(true)
        pollStartRef.current = Date.now()
        void pollStatus(code)
      }
    } catch (e) {
      if (!cancelledRef.current) {
        setError(e instanceof Error ? e.message : String(e))
      }
    }
  }, [pollStatus, stopPolling])

  // 切换路由 code 时重置并采集
  useEffect(() => {
    cancelledRef.current = false
    setInput(routeCode)
    setActiveCode(routeCode)
    setTask(null)
    setData(null)
    if (routeCode) void startCollect(routeCode, false)
    return () => {
      cancelledRef.current = true
      stopPolling()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode])

  const doSearch = () => {
    const c = input.trim()
    if (!c) return
    if (c === routeCode) {
      void startCollect(c, false)
    } else {
      navigate(`/stock/data/${encodeURIComponent(c)}`)
    }
  }

  const resumePolling = () => {
    if (!activeCode) return
    setTimedOut(false)
    setPolling(true)
    pollStartRef.current = Date.now()
    void pollStatus(activeCode)
  }

  const sourceErrorEntries = Object.entries(data?.source_errors ?? {})
  const isBusy = polling || (!data && !error && !!activeCode)

  return (
    <PageShell
      title='全维度数据'
      actions={
        <div className='flex items-center gap-2'>
          <Input
            placeholder='股票代码，如 600519'
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doSearch()}
            className='w-48'
          />
          <Button onClick={doSearch} disabled={!input.trim()}>
            <Search className='mr-1 h-4 w-4' />
            查询
          </Button>
          {data && (
            <Button
              variant='outline'
              onClick={() => void startCollect(activeCode, true)}
              disabled={isBusy}
            >
              <RefreshCw className={`mr-1 h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
              重新采集
            </Button>
          )}
        </div>
      }
    >
      {!activeCode && (
        <div className='space-y-3'>
          <p className='text-sm text-muted-foreground'>
            输入 6 位股票代码，一键并发抓取十二章全维度数据（行情/赛道/估值/财务/筹码/情绪/解禁/研报/公告/综合评估 + 互动/热度）。普通数据查询零 token。
          </p>
          <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
            <span>试试：</span>
            {[
              { code: '600519', label: '贵州茅台' },
              { code: '300750', label: '宁德时代' },
              { code: '000001', label: '平安银行' },
            ].map((s) => (
              <button
                key={s.code}
                type='button'
                className='rounded-md border px-2.5 py-1 hover:bg-accent hover:text-foreground'
                onClick={() => {
                  setInput(s.code)
                  navigate(`/stock/data/${s.code}`)
                }}
              >
                {s.label} {s.code}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeCode && isBusy && (
        <Card>
          <CardContent className='space-y-2 pt-6'>
            <p className='flex items-center gap-2 text-sm font-medium'>
              <Loader2 className='h-4 w-4 animate-spin' />
              正在并发采集全维度数据…
            </p>
            {task?.current_chapter && (
              <p className='text-sm text-muted-foreground'>{task.current_chapter}</p>
            )}
            <p className='text-xs text-muted-foreground'>
              首次采集需连接约 20 个公开数据源，完成后当日缓存秒开（0 token）。
            </p>
          </CardContent>
        </Card>
      )}

      {timedOut && (
        <div className='mb-4 flex items-center justify-between rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'>
          <span>前端已停止等待，但后端采集仍会继续。</span>
          <Button variant='outline' size='sm' onClick={resumePolling}>
            继续查看进度
          </Button>
        </div>
      )}

      {error && (
        <div className='mb-4 flex items-center justify-between rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive'>
          <span>{error}</span>
          <Button
            variant='outline'
            size='sm'
            onClick={() => void startCollect(activeCode, false)}
          >
            重试采集
          </Button>
        </div>
      )}

      {data && (
        <div className='space-y-4'>
          {/* 状态条 */}
          <div className='flex flex-wrap items-center gap-3 text-xs text-muted-foreground'>
            <Badge variant={data.cached ? 'secondary' : 'default'}>
              {data.cached ? '当日缓存' : '实时采集'}
            </Badge>
            <span>{data.name}（{data.code}）</span>
            <span>采集时间 {data.fetched_at}</span>
            <span>共 {data.chapters.length} 个章节</span>
          </div>

          {sourceErrorEntries.length > 0 && (
            <details className='rounded-md border border-amber-200 bg-amber-50/60 px-4 py-2 text-xs dark:border-amber-900/50 dark:bg-amber-950/20'>
              <summary className='cursor-pointer text-amber-700 dark:text-amber-300'>
                <AlertTriangle className='mr-1 inline h-3.5 w-3.5' />
                部分数据源暂不可用（{sourceErrorEntries.length} 项），其余数据不受影响（点击展开技术详情）
              </summary>
              <ul className='mt-2 space-y-1 text-muted-foreground'>
                {sourceErrorEntries.map(([k, msg]) => (
                  <li key={k}>
                    <span className='font-mono font-semibold'>{k}</span>：{msg}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className='grid gap-6 lg:grid-cols-[200px_1fr]'>
            {/* 章节目录 */}
            <aside className='hidden lg:block'>
              <div className='sticky top-20 space-y-2 rounded-lg border bg-card p-3'>
                <p className='text-xs font-semibold text-muted-foreground'>章节目录</p>
                <nav className='flex flex-col gap-1.5 text-xs'>
                  {data.chapters.map((ch) => (
                    <a
                      key={ch.key}
                      href={`#data-${ch.key}`}
                      className='text-muted-foreground hover:text-foreground'
                    >
                      {ch.title}
                    </a>
                  ))}
                </nav>
              </div>
            </aside>

            {/* 章节内容 */}
            <div className='space-y-4'>
              {data.chapters.map((ch) => (
                <Card key={ch.key} id={`data-${ch.key}`}>
                  <CardHeader className='pb-2'>
                    <CardTitle className='text-base'>{ch.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {COLLAPSED_BY_DEFAULT.has(ch.key) ? (
                      <details>
                        <summary className='cursor-pointer text-xs text-muted-foreground'>
                          查看本章全部数据
                        </summary>
                        <div className='mt-3 overflow-x-auto'>
                          <MarkdownViewer content={ch.data_md} />
                        </div>
                      </details>
                    ) : (
                      <div className='overflow-x-auto'>
                        <MarkdownViewer content={ch.data_md} />
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}
    </PageShell>
  )
}
