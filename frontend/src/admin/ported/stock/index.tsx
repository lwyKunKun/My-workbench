import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, RefreshCw, TrendingUp, TrendingDown, BarChart3, Sparkles } from 'lucide-react'
import { Link } from '@/admin/compat/router'
import { fetchSnapshot, type Snapshot } from '@/admin/pw-api/stock'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'

const RECENT_KEY = 'wb_stock_recent_codes'

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
  } catch {
    return []
  }
}

function fmt(v: unknown, digits = 2): string {
  if (v == null || v === '') return '--'
  const n = Number(v)
  return Number.isFinite(n) ? n.toFixed(digits) : String(v)
}

function fmtYi(v: unknown): string {
  if (v == null || v === '') return '--'
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + ' 亿'
  if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(2) + ' 万'
  return n.toFixed(0)
}

function pctColor(v: number | undefined): string {
  if (v == null) return 'text-muted-foreground'
  if (v > 0) return 'text-red-600 dark:text-red-400'
  if (v < 0) return 'text-emerald-600 dark:text-emerald-400'
  return 'text-muted-foreground'
}

/** 行情看板：输入代码 → 行情 / 估值 / 资金流 / 概念 一屏展示（数据底座为全维度快照） */
export function StockDashboardPage() {
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [recent, setRecent] = useState<string[]>(loadRecent)

  useEffect(() => {
    // 支持 ?code=600519 直达
    const params = new URLSearchParams(window.location.search)
    const q = params.get('code')
    if (q) {
      setInput(q)
      setKeyword(q)
    }
  }, [])

  const code = useMemo(() => keyword.trim(), [keyword])

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['stockSnapshot', code],
    queryFn: () => fetchSnapshot(code),
    enabled: code.length > 0,
    retry: false,
    staleTime: 15_000,
  })

  const search = () => {
    const c = input.trim()
    if (!c) return
    setKeyword(c)
    setRecent((prev) => {
      const next = [c, ...prev.filter((x) => x !== c)].slice(0, 8)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      return next
    })
  }

  const snap: Snapshot | undefined = data
  const quote = snap?.quote && 'name' in snap.quote ? snap.quote : undefined
  const valuation = snap?.valuation
  const ffMin = snap?.fund_flow_minute
  const ffDay = snap?.fund_flow_daily
  const concept = snap?.concept

  const up = (quote?.change_pct ?? 0) >= 0

  return (
    <PageShell
      title='行情看板'
      actions={
        <div className='flex items-center gap-2'>
          <Input
            placeholder='股票代码，如 600519 / sz000001'
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
            className='w-56'
          />
          <Button onClick={search} disabled={isFetching && !!code}>
            <Search className='mr-1 h-4 w-4' />
            查询
          </Button>
          {code && (
            <Button variant='outline' size='icon' onClick={() => refetch()}>
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          )}
          {code && (
            <Link to={`/stock/data/${code}`}>
              <Button variant='outline'>
                <BarChart3 className='mr-1 h-4 w-4' />
                全维度数据
              </Button>
            </Link>
          )}
          {code && (
            <Link to={`/stock/report/${code}`}>
              <Button variant='outline'>
                <Sparkles className='mr-1 h-4 w-4' />
                AI 报告
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {!code && (
        <div className='space-y-3'>
          <p className='text-sm text-muted-foreground'>
            输入 6 位代码查询实时行情、估值结论、资金流与概念板块（普通查询零 token）。
          </p>
          {recent.length > 0 && (
            <div className='flex flex-wrap gap-2'>
              {recent.map((c) => (
                <Badge
                  key={c}
                  variant='secondary'
                  className='cursor-pointer'
                  onClick={() => {
                    setInput(c)
                    setKeyword(c)
                  }}
                >
                  {c}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {code && isLoading && <p className='text-sm text-muted-foreground'>加载中…</p>}

      {code && snap && (
        <div className='space-y-4'>
          {quote?.stale_reason && (
            <p className='text-sm text-amber-600'>⚠️ {quote.stale_reason}</p>
          )}
          {valuation?.error && (
            <p className='text-sm text-destructive'>估值：{valuation.error}</p>
          )}
          {ffMin?.note && <p className='text-sm text-amber-600'>资金流：{ffMin.note}</p>}
          {concept?.error && (
            <p className='text-sm text-destructive'>概念板块：{concept.error}</p>
          )}

          <div className='grid gap-4 lg:grid-cols-2'>
            {/* 实时行情 */}
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center justify-between text-base'>
                  <span>
                    {quote?.name ?? code}
                    <span className='ml-2 text-xs font-normal text-muted-foreground'>
                      {snap.code}
                    </span>
                  </span>
                  {quote && (
                    <span className={`flex items-center gap-1 ${pctColor(quote.change_pct)}`}>
                      {up ? <TrendingUp className='h-4 w-4' /> : <TrendingDown className='h-4 w-4' />}
                      {fmt(quote.price)}（{fmt(quote.change_pct)}%）
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {quote ? (
                  <dl className='grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3'>
                    <Item label='昨收' value={fmt(quote.last_close)} />
                    <Item label='今开' value={fmt(quote.open)} />
                    <Item label='最高' value={`${fmt(quote.high)} / 最低 ${fmt(quote.low)}`} />
                    <Item label='成交额' value={`${fmt(quote.amount_wan, 0)} 万`} />
                    <Item label='换手率' value={`${fmt(quote.turnover_pct)}%`} />
                    <Item label='振幅' value={`${fmt(quote.amplitude_pct)}%`} />
                    <Item label='总市值' value={`${fmt(quote.mcap_yi, 1)} 亿`} />
                    <Item label='流通市值' value={`${fmt(quote.float_mcap_yi, 1)} 亿`} />
                    <Item label='量比' value={fmt(quote.vol_ratio)} />
                    <Item label='PE(TTM)' value={fmt(quote.pe_ttm, 1)} />
                    <Item label='PE(静态)' value={fmt(quote.pe_static, 1)} />
                    <Item label='PB' value={fmt(quote.pb, 2)} />
                  </dl>
                ) : (
                  <p className='text-sm text-muted-foreground'>未取到行情</p>
                )}
              </CardContent>
            </Card>

            {/* 估值结论 */}
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='text-base'>估值结论</CardTitle>
              </CardHeader>
              <CardContent>
                {valuation && !valuation.error ? (
                  <div className='space-y-3'>
                    <div className='flex flex-wrap items-center gap-2'>
                      {valuation.peg != null && (
                        <Badge
                          variant={
                            valuation.peg < 1
                              ? 'default'
                              : valuation.peg <= 1.5
                                ? 'secondary'
                                : 'destructive'
                          }
                        >
                          PEG {fmt(valuation.peg)} · {valuation.peg_verdict}
                        </Badge>
                      )}
                      {valuation.covered ? (
                        <Badge variant='outline'>
                          {valuation.analyst_count} 家机构覆盖
                        </Badge>
                      ) : (
                        <Badge variant='outline'>无机构一致预期</Badge>
                      )}
                    </div>
                    <dl className='grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3'>
                      <Item label='前向PE' value={valuation.pe_fwd != null ? fmt(valuation.pe_fwd, 1) : '--'} />
                      <Item label='EPS 当年/次年' value={`${fmt(valuation.eps_cur)} / ${fmt(valuation.eps_next)}`} />
                      <Item label='预期增速' value={valuation.cagr_pct != null ? `${fmt(valuation.cagr_pct, 1)}%` : '--'} />
                      <Item label='PE 消化年限' value={valuation.digest_years != null ? `${fmt(valuation.digest_years, 1)} 年` : '--'} />
                      <Item label='PE(TTM)' value={fmt(valuation.pe_ttm, 1)} />
                      <Item label='PB' value={fmt(valuation.pb, 2)} />
                    </dl>
                  </div>
                ) : (
                  <p className='text-sm text-muted-foreground'>
                    {valuation?.error ?? '暂无估值数据'}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* 资金流 */}
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='text-base'>资金流</CardTitle>
              </CardHeader>
              <CardContent>
                <div className='space-y-3 text-sm'>
                  {ffMin?.available === false ? (
                    <p className='text-muted-foreground'>{ffMin.note}</p>
                  ) : ffMin?.main_net_total_wan != null ? (
                    <div className='flex items-center gap-2'>
                      <span className='text-muted-foreground'>当日主力净流入</span>
                      <span className={pctColor(ffMin.main_net_total)}>
                        {fmtYi(ffMin.main_net_total)} 元
                      </span>
                      {ffMin.signal && (
                        <Badge variant='outline'>
                          {ffMin.signal === 'bullish' ? '偏多' : '偏空'}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <p className='text-muted-foreground'>分钟级资金流暂无</p>
                  )}
                  {ffDay?.windows && '5d' in ffDay.windows ? (
                    <dl className='grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4'>
                      <Item label='5日' value={fmtYi(ffDay.windows['5d'])} />
                      <Item label='20日' value={fmtYi(ffDay.windows['20d'])} />
                      <Item label='60日' value={fmtYi(ffDay.windows['60d'])} />
                      <Item
                        label='趋势'
                        value={`${ffDay.trend ?? '--'}（${ffDay.source ?? ''}）`}
                      />
                    </dl>
                  ) : (
                    ffDay?.note && <p className='text-muted-foreground'>{ffDay.note}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 概念板块 */}
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='text-base'>
                  概念板块{concept?.total != null ? `（${concept.total}）` : ''}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {concept?.tags && concept.tags.length > 0 ? (
                  <>
                    <div className='mb-3 flex flex-wrap gap-1.5'>
                      {concept.tags.slice(0, 24).map((t) => (
                        <Badge key={t} variant='secondary'>
                          {t}
                        </Badge>
                      ))}
                    </div>
                    {concept.boards && concept.boards.length > 0 && (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>板块</TableHead>
                            <TableHead className='text-right'>涨幅</TableHead>
                            <TableHead>领涨股</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {concept.boards.slice(0, 10).map((b) => (
                            <TableRow key={b.code || b.name}>
                              <TableCell>{b.name}</TableCell>
                              <TableCell className={`text-right ${pctColor(Number(b.change_pct))}`}>
                                {b.change_pct == null ? '--' : `${fmt(b.change_pct)}%`}
                              </TableCell>
                              <TableCell>{b.lead_stock || '--'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </>
                ) : (
                  <p className='text-sm text-muted-foreground'>暂无概念板块数据</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </PageShell>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className='text-xs text-muted-foreground'>{label}</dt>
      <dd className='font-medium tabular-nums'>{value}</dd>
    </div>
  )
}
