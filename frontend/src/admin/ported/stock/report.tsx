import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from '@/admin/compat/router'
import {
  AlertTriangle,
  Archive,
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchStockReport,
  fetchStockReportMarkdown,
  fetchStockReportStatus,
  generateStockReport,
  retryStockReportChapter,
  type FullReport,
  type ReportChapterBrief,
  type ReportTaskStatus,
} from '@/admin/pw-api/stock'
import { getAiRuntimeOptions, type AiRuntimeOptions } from '@/admin/pw-api/ai-models'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { chapterStateLabel, ReportViewer } from './report-viewer'

const DEFAULT_CODES = [
  { code: '600519', label: '贵州茅台 600519' },
  { code: '300750', label: '宁德时代 300750' },
  { code: '000001', label: '平安银行 000001' },
]

function isDoneStatus(status?: string) {
  return status === 'done' || status === 'done_with_warnings'
}

/** 12 章状态 chip 的配色 */
function chipClass(state: string) {
  switch (state) {
    case 'ok':
      return 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-400'
    case 'generating':
    case 'data_ok':
      return 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-400'
    case 'comment_failed':
    case 'data_failed':
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400'
    default:
      return 'border-border bg-muted/40 text-muted-foreground'
  }
}

/**
 * AI 全维度报告页：
 * - 手动触发避免意外产生 token；当日已生成直接读缓存；模型中心 stock_report 绑定默认模型，支持临时切换
 * - 生成中按 12 章状态实时展示进度；支持单章失败重试、超时恢复轮询、Markdown 复制/下载
 */
export function StockReportPage() {
  const params = useParams<{ code?: string }>()
  const navigate = useNavigate()
  const routeCode = (params.code ?? '').trim()

  const [input, setInput] = useState(routeCode)
  const [activeCode, setActiveCode] = useState('')
  const [report, setReport] = useState<FullReport | null>(null)
  const [task, setTask] = useState<ReportTaskStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [polling, setPolling] = useState(false)
  const [retryingKey, setRetryingKey] = useState('')
  const [error, setError] = useState('')
  const [timedOut, setTimedOut] = useState(false)
  const [copied, setCopied] = useState(false)

  const [modelOptions, setModelOptions] = useState<AiRuntimeOptions | null>(null)
  // '' 表示跟随功能绑定默认模型
  const [selectedModelId, setSelectedModelId] = useState<string>('')

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollStartRef = useRef(0)
  const cancelledRef = useRef(false)
  const retryingRef = useRef(false)
  const reportRef = useRef<FullReport | null>(null)
  reportRef.current = report

  const stopPolling = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    setPolling(false)
  }, [])

  const loadReport = useCallback(async (code: string) => {
    const loaded = await fetchStockReport(code)
    if (!loaded) throw new Error('报告任务已完成，但未找到生成结果')
    setReport(loaded)
    return loaded
  }, [])

  const pollStatus = useCallback(
    async (code: string) => {
      if (cancelledRef.current) return
      if (Date.now() - pollStartRef.current > 10 * 60 * 1000) {
        setTimedOut(true)
        setPolling(false)
        setRetryingKey('')
        retryingRef.current = false
        return
      }
      try {
        const st = await fetchStockReportStatus(code)
        setTask(st)
        if (isDoneStatus(st.status)) {
          stopPolling()
          try {
            await loadReport(code)
          } catch (e) {
            setError(e instanceof Error ? e.message : '读取报告失败')
          } finally {
            setRetryingKey('')
            retryingRef.current = false
          }
          return
        }
        if (st.status === 'failed') {
          stopPolling()
          setError(st.error || '报告任务失败')
          if (retryingRef.current && reportRef.current) {
            // 单章重试失败不影响原报告：重新拉一次原报告保留展示
            loadReport(code).catch(() => {})
          }
          setRetryingKey('')
          retryingRef.current = false
          return
        }
      } catch (e) {
        if (!cancelledRef.current) {
          setError(e instanceof Error ? e.message : '查询进度失败')
        }
      }
      if (!cancelledRef.current) {
        timerRef.current = setTimeout(() => void pollStatus(code), 2500)
      }
    },
    [loadReport, stopPolling]
  )

  const beginPolling = useCallback(
    (code: string, keepReport: boolean) => {
      stopPolling()
      setTimedOut(false)
      setError('')
      setPolling(true)
      pollStartRef.current = Date.now()
      if (!keepReport) setReport(null)
      void pollStatus(code)
    },
    [pollStatus, stopPolling]
  )

  // 读取功能模型绑定选项（供模型下拉展示默认模型与可用模型）
  useEffect(() => {
    getAiRuntimeOptions('stock_report')
      .then(setModelOptions)
      .catch(() => setModelOptions(null))
  }, [])

  // 路由代码变化时：只读缓存，不自动消耗 token
  useEffect(() => {
    cancelledRef.current = false
    stopPolling()
    setRetryingKey('')
    retryingRef.current = false
    setError('')
    setTimedOut(false)
    setInput(routeCode)
    setActiveCode(routeCode)
    setReport(null)
    setTask(null)
    if (!routeCode) {
      setLoading(false)
      return () => {
        cancelledRef.current = true
      }
    }
    setLoading(true)
    fetchStockReport(routeCode)
      .then((loaded) => {
        if (cancelledRef.current) return
        if (loaded) {
          setReport(loaded)
          setTask({
            code: routeCode,
            status: 'done',
            progress: { done: loaded.chapters.length, total: loaded.chapters.length },
          })
        }
      })
      .catch((e) => {
        if (!cancelledRef.current) setError(e instanceof Error ? e.message : '读取报告失败')
      })
      .finally(() => {
        if (!cancelledRef.current) setLoading(false)
      })
    return () => {
      cancelledRef.current = true
      stopPolling()
    }
  }, [routeCode, stopPolling])

  const submitSearch = (e?: React.FormEvent) => {
    e?.preventDefault()
    const c = input.trim()
    if (!c) return
    navigate(`/stock/report/${c}`)
  }

  const startGeneration = async (refresh: boolean) => {
    const code = activeCode || routeCode
    if (!code) return
    if (refresh && !window.confirm('重新生成会再次调用 AI 并产生 token 费用，确定继续吗？')) return
    setError('')
    setTimedOut(false)
    try {
      const result = await generateStockReport(code, {
        refresh,
        modelId: selectedModelId ? Number(selectedModelId) : null,
      })
      setTask(result)
      if (isDoneStatus(result.status) && result.cached) {
        await loadReport(code)
        return
      }
      beginPolling(code, false)
    } catch (e) {
      setError(e instanceof Error ? e.message : '发起生成失败')
    }
  }

  const retryChapter = async (key: string) => {
    if (!activeCode) return
    setError('')
    setRetryingKey(key)
    retryingRef.current = true
    try {
      const st = await retryStockReportChapter(activeCode, key)
      setTask(st)
      beginPolling(activeCode, true)
    } catch (e) {
      setRetryingKey('')
      retryingRef.current = false
      setError(e instanceof Error ? e.message : '发起重试失败')
    }
  }

  const resumePolling = () => {
    if (activeCode) beginPolling(activeCode, true)
  }

  const getMarkdown = async () => {
    if (report?.full_markdown) return report.full_markdown
    if (activeCode) return fetchStockReportMarkdown(activeCode)
    return ''
  }

  const copyMarkdown = async () => {
    const md = await getMarkdown()
    if (!md) return
    await navigator.clipboard.writeText(md)
    setCopied(true)
    toast.success('报告 Markdown 已复制')
    setTimeout(() => setCopied(false), 2000)
  }

  const downloadMarkdown = async () => {
    const md = await getMarkdown()
    if (!md) return
    const day = (report?.meta.generated_at || new Date().toISOString()).slice(0, 10)
    const name = report?.name || activeCode
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}-${activeCode}-${day}-全维度报告.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const defaultModel = modelOptions?.models.find((m) => m.id === modelOptions.defaultModelId)
  const progress = task?.progress ?? { done: 0, total: 12 }
  const pct = Math.min(100, Math.round(((progress.done || 0) / (progress.total || 12)) * 100))
  const taskChapters: ReportChapterBrief[] =
    task?.chapters?.length
      ? task.chapters
      : []
  const failedCount = (report?.chapters ?? []).filter(
    (c) => c.state === 'comment_failed' || c.state === 'data_failed'
  ).length
  const busy = polling || (!!task && ['pending', 'aggregating', 'generating', 'assembling', 'retrying'].includes(task.status) && !report)

  return (
    <PageShell
      title='AI 全维度报告'
      actions={
        <form onSubmit={submitSearch} className='flex flex-wrap items-center gap-2'>
          <div className='relative'>
            <Search className='pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground' />
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='股票代码，如 600519'
              className='w-44 pl-8'
            />
          </div>
          <Button type='submit' variant='secondary'>
            查询
          </Button>
          <Link to='/stock/archive'>
            <Button type='button' variant='outline'>
              <Archive className='mr-1.5 size-4' />
              报告归档
            </Button>
          </Link>
        </form>
      }
    >
      {/* 未输入代码的空状态 */}
      {!routeCode && (
        <Card>
          <CardContent className='space-y-4 py-8 text-center'>
            <Sparkles className='mx-auto size-9 text-primary' />
            <div>
              <h3 className='text-lg font-semibold'>AI 十二章个股深度报告</h3>
              <p className='mt-1 text-sm text-muted-foreground'>
                先并发聚合约 20 个公开数据源（零 token），再按章调用模型中心 AI 写点评与综合评估。当日已生成的报告直接读取缓存，不重复消耗 token。
              </p>
            </div>
            <div className='flex flex-wrap items-center justify-center gap-2 text-sm'>
              <span className='text-muted-foreground'>试试：</span>
              {DEFAULT_CODES.map((d) => (
                <Button
                  key={d.code}
                  variant='outline'
                  size='sm'
                  onClick={() => navigate(`/stock/report/${d.code}`)}
                >
                  {d.label}
                </Button>
              ))}
            </div>
            <div className='pt-2 text-xs text-muted-foreground'>
              也可先查看 <Link to='/stock/archive' className='text-primary underline'>已生成的报告归档</Link>
            </div>
          </CardContent>
        </Card>
      )}

      {routeCode && (
        <div className='space-y-4'>
          {/* 操作控制卡 */}
          <Card>
            <CardContent className='space-y-3 py-4'>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <div className='flex flex-wrap items-center gap-2'>
                  <h3 className='text-base font-semibold'>
                    {report ? `${report.name}（${report.code}）` : `股票代码 ${activeCode}`}
                  </h3>
                  {activeCode && (
                    <Link to={`/stock/data/${activeCode}`} className='text-xs text-primary underline underline-offset-4'>
                      查看全维度纯数据 →
                    </Link>
                  )}
                </div>
                <div className='flex flex-wrap items-center gap-2'>
                  {/* 模型选择：默认跟随模型中心绑定，allowOverride 时可临时换模型 */}
                  <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                    <Settings2 className='size-3.5' />
                    <span>模型</span>
                  </div>
                  <Select
                    value={selectedModelId || '__default__'}
                    onValueChange={(v) => setSelectedModelId(v === '__default__' ? '' : v)}
                    disabled={modelOptions?.allowOverride === false}
                  >
                    <SelectTrigger className='h-9 w-64 text-xs'>
                      <SelectValue placeholder='跟随功能绑定模型' />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='__default__' className='text-xs'>
                        {defaultModel
                          ? `默认：${defaultModel.displayName}（${defaultModel.modelKey}）`
                          : '跟随功能绑定模型（未绑定）'}
                      </SelectItem>
                      {(modelOptions?.models ?? []).map((m) => (
                        <SelectItem key={m.id} value={String(m.id)} className='text-xs'>
                          {m.displayName}（{m.modelKey}）
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {!report && !polling && (
                    <Button onClick={() => void startGeneration(false)} disabled={loading}>
                      <Sparkles className='mr-1.5 size-4' />
                      生成全维度报告
                    </Button>
                  )}
                  {report && (
                    <>
                      <Button variant='outline' size='sm' onClick={() => void copyMarkdown()}>
                        {copied ? <Check className='mr-1.5 size-3.5' /> : <Copy className='mr-1.5 size-3.5' />}
                        复制全文
                      </Button>
                      <Button variant='outline' size='sm' onClick={() => void downloadMarkdown()}>
                        <Download className='mr-1.5 size-3.5' />
                        下载 .md
                      </Button>
                      <Button
                        variant='secondary'
                        size='sm'
                        disabled={polling}
                        onClick={() => void startGeneration(true)}
                      >
                        <RefreshCw className={`mr-1.5 size-3.5 ${polling ? 'animate-spin' : ''}`} />
                        重新生成
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                <span>
                  {modelOptions?.configured === false
                    ? '模型中心尚未绑定默认模型：可直接在上方选择一个可用模型生成，或前往「模型中心 → 功能模型」绑定「个股全维度报告」。'
                    : '手动生成避免意外产生 token；普通查询不收费，当日缓存命中不重复调用 AI。'}
                </span>
                <Link to='/models/features' className='text-primary underline underline-offset-4'>
                  模型中心绑定 →
                </Link>
              </div>
            </CardContent>
          </Card>

          {loading && (
            <div className='flex items-center gap-2 text-sm text-muted-foreground'>
              <Loader2 className='size-4 animate-spin' />
              正在检查 {activeCode} 当日缓存报告…
            </div>
          )}

          {/* 尚未生成引导 */}
          {!loading && !report && !polling && !task && (
            <Card className='border-dashed'>
              <CardContent className='space-y-3 py-10 text-center'>
                <p className='text-base font-medium'>尚未生成 {activeCode} 的今日报告</p>
                <p className='text-sm text-muted-foreground'>
                  点击「生成全维度报告」开始：先聚合约 20 个公开数据源，再分章调用 AI 点评（11 章并发 + 综合评估汇总）。
                </p>
              </CardContent>
            </Card>
          )}

          {/* 生成 / 重试进度 */}
          {(polling || (task && busy)) && !report && (
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <Loader2 className='size-4 animate-spin text-primary' />
                  {task?.status === 'aggregating' || task?.status === 'pending'
                    ? '正在聚合全维度数据（零 token）…'
                    : '正在分章生成 AI 报告…'}
                  <span className='ms-auto text-sm font-semibold text-primary'>{pct}%</span>
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='h-2 w-full overflow-hidden rounded-full bg-muted'>
                  <div
                    className='h-full bg-primary transition-all duration-500'
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {task?.current_chapter && (
                  <p className='text-xs text-muted-foreground'>当前进度：{task.current_chapter}</p>
                )}
                {taskChapters.length > 0 && (
                  <div className='grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'>
                    {taskChapters.map((ch) => (
                      <div
                        key={ch.key}
                        className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs ${chipClass(ch.state)}`}
                      >
                        <span className='truncate'>{ch.title}</span>
                        <span className='ms-2 shrink-0'>{chapterStateLabel(ch.state)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 单章重试进行中横幅（保留原报告展示） */}
          {report && (polling || retryingKey) && (
            <div className='flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300'>
              <Loader2 className='size-4 animate-spin' />
              <span>
                正在{retryingKey ? `重试章节（${task?.current_chapter || retryingKey}）` : '生成报告'}，完成后自动刷新；其余章节保持可读。
              </span>
            </div>
          )}

          {/* 超时恢复 */}
          {timedOut && (
            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300'>
              <span className='flex items-center gap-2'>
                <AlertTriangle className='size-4' />
                前端已停止等待，但后端任务仍会继续。可点击「继续查看进度」恢复轮询。
              </span>
              <Button size='sm' variant='outline' onClick={resumePolling}>
                继续查看进度
              </Button>
            </div>
          )}

          {/* 错误提示 */}
          {error && (
            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive'>
              <span className='flex items-center gap-2'>
                <AlertTriangle className='size-4 shrink-0' />
                <span>{error}</span>
              </span>
              <div className='flex items-center gap-2'>
                {error.includes('未绑定') && (
                  <Link to='/models/features'>
                    <Button size='sm' variant='outline'>去绑定模型</Button>
                  </Link>
                )}
                {report && !polling && (
                  <Button size='sm' variant='outline' onClick={() => void loadReport(activeCode).then(() => setError('')).catch(() => {})}>
                    刷新报告
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* 已生成报告主体 */}
          {report && (
            <>
              {(report.meta.industry || (report.meta.concept_tags ?? []).length > 0) && (
                <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                  {report.meta.industry && <Badge variant='secondary'>行业：{report.meta.industry}</Badge>}
                  {(report.meta.concept_tags ?? []).slice(0, 8).map((tag) => (
                    <Badge key={tag} variant='outline' className='font-normal'>{tag}</Badge>
                  ))}
                </div>
              )}
              {failedCount > 0 && (
                <div className='text-xs text-muted-foreground'>
                  有 {failedCount} 个章节生成未完成，可点击对应章节下方的「重试」按钮单独重新生成（不影响其他章节）。
                </div>
              )}
              <ReportViewer
                report={report}
                cacheLabel={task?.cached ? '当日缓存' : '完整报告'}
                allowRetry
                idPrefix='report'
                retryingKey={retryingKey}
                onRetry={(key) => void retryChapter(key)}
              />
            </>
          )}
        </div>
      )}
    </PageShell>
  )
}
