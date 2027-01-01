import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from '@/admin/compat/router'
import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Plus,
  RotateCw,
  Search,
} from 'lucide-react'
import {
  fetchStockReport,
  fetchStockReportList,
  fetchStockReportStatus,
  retryStockReportChapter,
  type FullReport,
  type ReportListItem,
  type ReportListResponse,
} from '@/admin/pw-api/stock'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import { Card, CardContent } from '@/admin/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import { ReportViewer } from './report-viewer'

function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fmtPct(value: number | null) {
  if (value === null || value === undefined) return '—'
  return `${value >= 0 ? '+' : ''}${Number(value).toFixed(2)}%`
}

export function StockArchivePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const sp = new URLSearchParams(location.search)
  const queryCode = (sp.get('code') || '').trim()
  const queryDate = (sp.get('date') || '').trim()
  const isDetail = !!queryCode && !!queryDate

  return isDetail ? (
    <ArchiveDetailView
      code={queryCode}
      date={queryDate}
      onBack={() => navigate('/astock/archive')}
    />
  ) : (
    <ArchiveListView onSelect={(item) => navigate(`/astock/archive?code=${encodeURIComponent(item.code)}&date=${encodeURIComponent(item.date)}`)} />
  )
}

function ArchiveListView({ onSelect }: { onSelect: (item: ReportListItem) => void }) {
  const navigate = useNavigate()
  const [filterDate, setFilterDate] = useState('')
  const [filterIndustry, setFilterIndustry] = useState('')
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })

  const [data, setData] = useState<ReportListResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchStockReportList({
        date: filterDate || undefined,
        industry: filterIndustry || undefined,
        keyword: keyword || undefined,
        page: pagination.pageNum,
        pageSize: pagination.pageSize,
      })
      setData(res)
      if (res.page !== pagination.pageNum) {
        setPagination((p) => ({ ...p, pageNum: res.page }))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载报告列表失败')
    } finally {
      setLoading(false)
    }
  }, [filterDate, filterIndustry, keyword, pagination])

  useEffect(() => {
    void load()
  }, [load])

  const resetFilters = () => {
    setFilterDate('')
    setFilterIndustry('')
    setKeywordInput('')
    setKeyword('')
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='报告归档'
      description='已生成的 AI 全维度分析报告 · 点击股票名称查看对应日期的完整报告'
      toolbar={false}
      actions={
        <div className='flex items-center gap-2'>
          <Button variant='outline' onClick={() => void load()} disabled={loading}>
            <RotateCw className={`mr-1.5 size-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button onClick={() => navigate('/astock/data')}>
            <Plus className='mr-1.5 size-4' />
            生成新报告
          </Button>
        </div>
      }
    >
      <Card>
        <CardContent className='space-y-4 pt-5'>
          {/* 筛选栏 */}
          <div className='flex flex-wrap items-center gap-3'>
            <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
              <span>日期</span>
              <Input
                type='date'
                value={filterDate}
                onChange={(e) => {
                  setFilterDate(e.target.value)
                  setPagination((p) => ({ ...p, pageNum: 1 }))
                }}
                className='h-9 w-40 text-xs'
              />
            </div>
            <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
              <span>行业</span>
              <Select
                value={filterIndustry || '__all__'}
                onValueChange={(v) => {
                  setFilterIndustry(v === '__all__' ? '' : v)
                  setPagination((p) => ({ ...p, pageNum: 1 }))
                }}
              >
                <SelectTrigger className='h-9 w-40 text-xs'>
                  <SelectValue placeholder='全部行业' />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='__all__' className='text-xs'>全部行业</SelectItem>
                  {(data?.industries ?? []).map((ind) => (
                    <SelectItem key={ind} value={ind} className='text-xs'>{ind}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setKeyword(keywordInput.trim())
                setPagination((p) => ({ ...p, pageNum: 1 }))
              }}
              className='flex items-center gap-1.5'
            >
              <div className='relative'>
                <Search className='pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground' />
                <Input
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  placeholder='搜索代码或名称'
                  className='h-9 w-40 pl-8 text-xs'
                />
              </div>
              <Button type='submit' size='sm' variant='secondary'>搜索</Button>
            </form>
            {(filterDate || filterIndustry || keyword) && (
              <Button size='sm' variant='ghost' onClick={resetFilters}>重置</Button>
            )}
            {data && (
              <span className='ms-auto text-xs text-muted-foreground'>共 {data.total} 份报告</span>
            )}
          </div>

          {error && (
            <div className='rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive'>{error}</div>
          )}

          {loading && !data ? (
            <div className='flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground'>
              <Loader2 className='size-4 animate-spin' />
              正在加载归档列表…
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className='py-16 text-center text-sm text-muted-foreground'>
              <FileText className='mx-auto mb-3 size-8 opacity-50' />
              <p>暂无符合条件的报告</p>
              <p className='mt-1 text-xs'>可前往「AI 报告」搜索股票并点击生成，或调整筛选条件</p>
            </div>
          ) : (
            <div className='overflow-x-auto rounded-lg border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className='w-28'>日期</TableHead>
                    <TableHead>股票</TableHead>
                    <TableHead>行业</TableHead>
                    <TableHead className='text-right'>现价</TableHead>
                    <TableHead className='text-right'>涨跌幅</TableHead>
                    <TableHead className='text-right'>PE(TTM)</TableHead>
                    <TableHead>模型</TableHead>
                    <TableHead className='text-right'>Tokens</TableHead>
                    <TableHead className='text-right'>耗时</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => {
                    const pct = item.change_pct
                    return (
                      <TableRow
                        key={`${item.date}-${item.code}`}
                        className='cursor-pointer'
                        onClick={() => onSelect(item)}
                      >
                        <TableCell className='text-muted-foreground'>{item.date}</TableCell>
                        <TableCell>
                          <span className='font-medium text-primary'>{item.name || '—'}</span>
                          <span className='ms-1.5 text-xs text-muted-foreground'>{item.code}</span>
                        </TableCell>
                        <TableCell className='text-xs'>{item.industry || '—'}</TableCell>
                        <TableCell className='text-right tabular-nums'>{item.price ?? '—'}</TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${
                            pct != null && pct > 0
                              ? 'text-red-600 dark:text-red-400'
                              : pct != null && pct < 0
                                ? 'text-green-600 dark:text-green-400'
                                : ''
                          }`}
                        >
                          {fmtPct(pct)}
                        </TableCell>
                        <TableCell className='text-right tabular-nums'>{item.pe_ttm ?? '—'}</TableCell>
                        <TableCell className='max-w-36 truncate text-xs' title={item.model}>{item.model || '—'}</TableCell>
                        <TableCell className='text-right tabular-nums'>{(item.total_tokens || 0).toLocaleString()}</TableCell>
                        <TableCell className='text-right text-xs tabular-nums'>{item.duration_s ? `${item.duration_s}s` : '—'}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {data && (
            <ServerPagination
              total={data.total}
              pageNum={data.page}
              pageSize={pagination.pageSize}
              disabled={loading}
              className='mt-3'
              onPageChange={(pageNum) =>
                setPagination((p) => ({ ...p, pageNum }))
              }
              onPageSizeChange={(pageSize) =>
                setPagination({ pageNum: 1, pageSize })
              }
            />
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}

function ArchiveDetailView({ code, date, onBack }: { code: string; date: string; onBack: () => void }) {
  const [report, setReport] = useState<FullReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryingKey, setRetryingKey] = useState('')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopRef = useRef(false)

  const isToday = date === localToday()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const loaded = await fetchStockReport(code, date)
      setReport(loaded)
      if (!loaded) setError(`未找到 ${code} 在 ${date} 生成的报告`)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载归档报告失败')
    } finally {
      setLoading(false)
    }
  }, [code, date])

  useEffect(() => {
    stopRef.current = false
    void load()
    return () => {
      stopRef.current = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [load])

  const retryChapter = async (key: string) => {
    if (!isToday || retryingKey) return
    setRetryingKey(key)
    setError('')
    try {
      await retryStockReportChapter(code, key)
      const startedAt = Date.now()
      const tick = async () => {
        if (stopRef.current) return
        if (Date.now() - startedAt > 10 * 60 * 1000) {
          setError('重试等待超时，请点击「刷新」查看最新结果')
          setRetryingKey('')
          return
        }
        try {
          const st = await fetchStockReportStatus(code)
          if (st.status === 'done' || st.status === 'done_with_warnings' || st.status === 'failed') {
            if (st.status === 'failed') setError(st.error || '章节重试失败')
            await load()
            setRetryingKey('')
            return
          }
        } catch {
          // 网络瞬时异常继续轮询
        }
        timerRef.current = setTimeout(() => void tick(), 2500)
      }
      timerRef.current = setTimeout(() => void tick(), 2500)
    } catch (e) {
      setRetryingKey('')
      setError(e instanceof Error ? e.message : '发起重试失败')
    }
  }

  const download = () => {
    if (!report?.full_markdown) return
    const blob = new Blob([report.full_markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.name}-${report.code}-${date}-全维度报告.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <PageShell
      title={report ? `${report.name}（${code}）` : `报告 ${code}`}
      description={`归档日期：${date}`}
      toolbar={false}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='ghost' onClick={onBack}>← 返回报告列表</Button>
          {report && (
            <>
              <Button variant='outline' onClick={download}>
                <Download className='mr-1.5 size-4' />
                下载 Markdown
              </Button>
            </>
          )}
        </div>
      }
    >
      {loading ? (
        <Card>
          <CardContent className='flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground'>
            <Loader2 className='size-4 animate-spin' />
            正在加载 {date} 的完整报告…
          </CardContent>
        </Card>
      ) : !report ? (
        <Card>
          <CardContent className='space-y-4 py-16 text-center text-sm text-muted-foreground'>
            <AlertTriangle className='mx-auto size-8 text-amber-500' />
            <p>{error || `未找到 ${code} 在 ${date} 的报告`}</p>
            <div className='flex justify-center gap-2'>
              <Button variant='outline' size='sm' onClick={() => void load()}>重新加载</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className='space-y-3'>
          {error && (
            <div className='rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive'>{error}</div>
          )}
          {retryingKey && (
            <Badge variant='secondary' className='gap-1.5'>
              <Loader2 className='size-3 animate-spin' />
              正在重试章节，完成后自动刷新…
            </Badge>
          )}
          <ReportViewer
            report={report}
            cacheLabel='历史归档'
            idPrefix={`archive-${date}-${code}`}
            allowRetry={isToday}
            retryingKey={retryingKey}
            onRetry={(key) => void retryChapter(key)}
          />
        </div>
      )}
    </PageShell>
  )
}
