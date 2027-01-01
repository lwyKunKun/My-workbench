import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from '@/admin/compat/router'
import { RefreshCw, Search, AlertTriangle, Loader2, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  collectMarketData,
  fetchMarketDataStatus,
  fetchMarketFullData,
  generateStockReport,
  fetchStockReportStatus,
  type DataTaskStatus,
  type FullDataResponse,
  type ReportTaskStatus,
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

/** 查询历史：本机 localStorage（含股票名），最近 10 条，按代码去重 */
interface QueryHistoryItem {
  code: string
  name: string
}
const HISTORY_KEY = 'wb_stock_query_history'

function loadHistory(): QueryHistoryItem[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((h) => h && typeof (h as QueryHistoryItem).code === 'string' && (h as QueryHistoryItem).code)
      .slice(0, 10)
      .map((h) => {
        const it = h as QueryHistoryItem
        return { code: String(it.code), name: String(it.name || it.code) }
      })
  } catch {
    return []
  }
}

/** AI 报告任务终态判断（与后端 report_task 状态对齐） */
function isReportDoneStatus(status?: string) {
  return status === 'done' || status === 'done_with_warnings'
}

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

  // ---------- 查询历史 ----------
  const [history, setHistory] = useState<QueryHistoryItem[]>(loadHistory)

  const pushHistory = useCallback((code: string, name: string) => {
    setHistory((prev) => {
      const next = [{ code, name: name || code }, ...prev.filter((h) => h.code !== code)].slice(0, 10)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const removeHistory = useCallback((code: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.code !== code)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const clearHistory = useCallback(() => {
    setHistory(() => {
      localStorage.removeItem(HISTORY_KEY)
      return []
    })
  }, [])

  const stopPolling = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    setPolling(false)
  }, [])

  const loadData = useCallback(async (code: string) => {
    const d = await fetchMarketFullData(code)
    pushHistory(code, d.name)
    if (cancelledRef.current) return
    setData(d)
  }, [pushHistory])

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

  // ---------- AI 点评（生成后自动进入报告归档） ----------
  const [genTask, setGenTask] = useState<ReportTaskStatus | null>(null)
  const [genPolling, setGenPolling] = useState(false)
  const [genError, setGenError] = useState('')
  const genTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const genStartRef = useRef(0)
  const genCancelledRef = useRef(false)

  const stopGenPolling = useCallback(() => {
    if (genTimerRef.current) clearTimeout(genTimerRef.current)
    genTimerRef.current = null
    setGenPolling(false)
  }, [])

  const pollGen = useCallback(
    async function loop(code: string) {
      if (genCancelledRef.current) return
      if (Date.now() - genStartRef.current > 10 * 60 * 1000) {
        stopGenPolling()
        setGenError('生成超时（10 分钟），可稍后点击「AI 点评」重试')
        return
      }
      try {
        const st = await fetchStockReportStatus(code)
        if (genCancelledRef.current) return
        setGenTask(st)
        if (isReportDoneStatus(st.status)) {
          stopGenPolling()
          toast.success(
            st.status === 'done_with_warnings'
              ? 'AI 点评已生成（部分章节有警告）并归档'
              : 'AI 点评已生成并归档'
          )
          return
        }
        if (st.status === 'failed') {
          stopGenPolling()
          setGenError(st.error || 'AI 点评生成失败')
          return
        }
      } catch (e) {
        if (!genCancelledRef.current) setGenError(e instanceof Error ? e.message : String(e))
      }
      if (!genCancelledRef.current) {
        genTimerRef.current = setTimeout(() => void loop(code), 2500)
      }
    },
    [stopGenPolling]
  )

  const startComment = useCallback(async () => {
    if (!activeCode || genPolling) return
    setGenError('')
    try {
      const st = await generateStockReport(activeCode)
      if (genCancelledRef.current) return
      setGenTask(st)
      if (isReportDoneStatus(st.status)) {
        toast.success(
          st.cached ? '当日 AI 点评已存在并归档，可在「报告归档」查看' : 'AI 点评已生成并归档'
        )
        return
      }
      if (st.status === 'failed') {
        setGenError(st.error || 'AI 点评生成失败')
        return
      }
      setGenPolling(true)
      genStartRef.current = Date.now()
      void pollGen(activeCode)
    } catch (e) {
      setGenError(e instanceof Error ? e.message : String(e))
    }
  }, [activeCode, genPolling, pollGen])

  // 切换路由 code 时重置并采集
  useEffect(() => {
    cancelledRef.current = false
    genCancelledRef.current = false
    setInput(routeCode)
    setActiveCode(routeCode)
    setTask(null)
    setData(null)
    setGenTask(null)
    setGenPolling(false)
    setGenError('')
    if (routeCode) void startCollect(routeCode, false)
    return () => {
      cancelledRef.current = true
      stopPolling()
      genCancelledRef.current = true
      stopGenPolling()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode])

  const doSearch = () => {
    const c = input.trim()
    if (!c) return
    if (c === routeCode) {
      void startCollect(c, false)
    } else {
      navigate(`/astock/data/${encodeURIComponent(c)}`)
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
      description='输入 6 位股票代码，一键并发抓取十二章全维度数据（行情/赛道/估值/财务/筹码/情绪/解禁/研报/公告/综合评估 + 互动/热度）。普通数据查询零 token。'
      toolbar={false}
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
          {data && !isBusy && (
            genPolling ? (
              <Button variant='outline' disabled>
                <Loader2 className='mr-1 h-4 w-4 animate-spin' />
                点评中 {genTask?.progress?.done ?? 0}/{genTask?.progress?.total ?? 12}
              </Button>
            ) : (
              <Button variant='outline' onClick={() => void startComment()}>
                <Sparkles className='mr-1 h-4 w-4' />
                AI 点评
              </Button>
            )
          )}
        </div>
      }
    >
      {/* 查询历史（本机存储，最近 10 条，点芯片直达，× 可删） */}
      {history.length > 0 && (
        <div className='rounded-xl border border-border bg-card px-4 py-3'>
          <div className='flex items-center justify-between gap-3'>
            <span className='text-sm font-medium'>查询历史（{history.length}）</span>
            <Button variant='outline' size='sm' className='h-7 text-xs' onClick={clearHistory}>
              清空
            </Button>
          </div>
          <div className='mt-2.5 flex flex-wrap gap-2'>
            {history.map((h) => (
              <span
                key={h.code}
                className='flex items-center gap-1 rounded-md border bg-muted/40 py-1 pl-2.5 pr-1 text-xs'
              >
                <button
                  type='button'
                  className='hover:text-primary'
                  onClick={() => navigate(`/astock/data/${h.code}`)}
                >
                  {h.name} {h.code}
                </button>
                <button
                  type='button'
                  aria-label={`删除 ${h.name} 的查询历史`}
                  className='flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground'
                  onClick={() => removeHistory(h.code)}
                >
                  <X className='size-3.5' />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* AI 点评状态行：生成中 / 失败 / 已归档 */}
      {genPolling && (
        <div className='flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300'>
          <Loader2 className='size-3.5 shrink-0 animate-spin' />
          AI 点评生成中 {genTask?.progress?.done ?? 0}/{genTask?.progress?.total ?? 12}
          {genTask?.current_chapter ? ` · 当前：${genTask.current_chapter}` : ''}，完成后自动进入「报告归档」
        </div>
      )}
      {genError && (
        <div className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'>
          AI 点评失败：{genError}（可点击右上角「AI 点评」重试）
        </div>
      )}
      {!genPolling && !genError && genTask && isReportDoneStatus(genTask.status) && (
        <div className='flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'>
          <Sparkles className='size-3.5 shrink-0' />
          AI 点评已生成并归档
          <button
            type='button'
            className='font-medium underline underline-offset-2'
            onClick={() => navigate('/astock/archive')}
          >
            前往报告归档查看
          </button>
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
