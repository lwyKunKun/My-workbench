import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCheck,
  Copy,
  DatabaseZap,
  ExternalLink,
  HeartPulse,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  acknowledgeDatasourceSync,
  checkDatasourceSyncNow,
  getDatasourceAiAdvice,
  getDatasourceSyncOverview,
  getDatasourceSyncReport,
  runDatasourceHealthCheck,
  type DatasourceAiSuggestion,
} from '@/admin/pw-api/stock-datasource-sync'
import { Button } from '@/admin/components/ui/button'
import { Badge } from '@/admin/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'

interface DatasourceSyncDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function fmtTime(value?: string | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

/** A股数据看板 · 上游数据源同步弹窗：版本同步报告 + 数据源健康 + AI 移植建议 */
export function DatasourceSyncDialog({ open, onOpenChange }: DatasourceSyncDialogProps) {
  const queryClient = useQueryClient()
  const [advice, setAdvice] = useState<{
    model?: string
    suggestions?: DatasourceAiSuggestion[]
    notice?: string
  } | null>(null)

  const overviewQuery = useQuery({
    queryKey: ['stockDatasourceSync'],
    queryFn: getDatasourceSyncOverview,
    enabled: open,
    refetchInterval: 600_000,
  })
  const overview = overviewQuery.data
  const updateAvailable = overview?.updateAvailable ?? false

  const reportQuery = useQuery({
    queryKey: ['stockDatasourceSyncReport'],
    queryFn: getDatasourceSyncReport,
    enabled: open && updateAvailable,
  })
  const report = reportQuery.data

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['stockDatasourceSync'] })
    void queryClient.invalidateQueries({ queryKey: ['stockDatasourceSyncReport'] })
  }

  const checkMutation = useMutation({
    mutationFn: checkDatasourceSyncNow,
    onSuccess: () => {
      toast.success('检查完成')
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '检查失败'),
  })

  const ackMutation = useMutation({
    mutationFn: acknowledgeDatasourceSync,
    onSuccess: () => {
      toast.success('已确认同步，基线已推进到上游最新版本')
      setAdvice(null)
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '确认失败'),
  })

  const healthMutation = useMutation({
    mutationFn: runDatasourceHealthCheck,
    onSuccess: () => {
      toast.success('探活完成')
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '探活失败'),
  })

  const aiMutation = useMutation({
    mutationFn: (regenerate: boolean) => getDatasourceAiAdvice(regenerate),
    onSuccess: (res) => {
      setAdvice({ model: res.model, suggestions: res.suggestions, notice: res.notice })
      toast.success('AI 移植建议已生成')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'AI 建议生成失败'),
  })

  const health = overview?.health

  const copyText = (text: string, label: string) => {
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${label}已复制`))
      .catch(() => toast.error('复制失败，请手动选择文本'))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[900px]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <DatabaseZap className='size-4' />
            数据源同步 · 上游 a-stock-data
          </DialogTitle>
          <DialogDescription>
            跟踪上游 Skill 仓库的数据源更新：基线 {overview?.baseVersion || '-'} → 上游{' '}
            {overview?.lastSeenVersion || '-'}
            {overview && (
              <a
                href={overview.skillUrl}
                target='_blank'
                rel='noopener noreferrer'
                className='ms-1 inline-flex items-center text-primary underline underline-offset-2'
              >
                SKILL.md
                <ExternalLink className='ms-0.5 inline size-3' />
              </a>
            )}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue='sync'>
          <TabsList>
            <TabsTrigger value='sync'>版本同步</TabsTrigger>
            <TabsTrigger value='health'>
              数据源健康
              {health && health.unhealthyNames.length > 0 && (
                <span className='ms-1 inline-flex size-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-semibold text-white'>
                  {health.unhealthyNames.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ---------- 版本同步 ---------- */}
          <TabsContent value='sync' className='space-y-3'>
            <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
              <span>
                上次检查：{fmtTime(overview?.lastCheckTime)}
                {overview?.lastStatus ? ` · ${overview.lastStatus}` : ''}
              </span>
              <Button
                size='sm'
                variant='outline'
                className='h-7 text-xs'
                disabled={checkMutation.isPending}
                onClick={() => checkMutation.mutate()}
              >
                {checkMutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <RefreshCw />
                )}
                立即检查
              </Button>
            </div>

            {!overviewQuery.isLoading && !updateAvailable && (
              <div className='rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'>
                上游与已同步基线一致（{overview?.baseVersion || '-'}），无需移植。
              </div>
            )}

            {updateAvailable && (
              <>
                <div className='flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'>
                  <AlertTriangle className='size-3.5 shrink-0' />
                  上游有更新：{report?.baseVersion || overview?.baseVersion || '-'} →{' '}
                  <span className='font-semibold'>{report?.headVersion || overview?.lastSeenVersion || '-'}</span>
                  <span className='font-mono opacity-70'>
                    {report?.baseSha || overview?.baseSha}…{report?.headSha || overview?.lastSeenSha}
                  </span>
                </div>

                {reportQuery.isLoading && (
                  <p className='flex items-center gap-2 text-xs text-muted-foreground'>
                    <Loader2 className='size-3.5 animate-spin' /> 正在生成更新报告…
                  </p>
                )}

                {report?.updateAvailable && (
                  <div className='space-y-3'>
                    {report.summary && (
                      <div>
                        <p className='mb-1 text-xs font-medium'>变更说明（优先取自上游 Release Notes）</p>
                        <pre className='max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-2.5 text-[11px] leading-relaxed'>
                          {report.summary}
                        </pre>
                      </div>
                    )}

                    {!!report.commits?.length && (
                      <div>
                        <p className='mb-1 text-xs font-medium'>提交列表（{report.commits.length}）</p>
                        <div className='max-h-32 space-y-1 overflow-y-auto rounded-lg border p-2'>
                          {report.commits.map((c) => (
                            <div key={c.sha} className='text-[11px] leading-snug'>
                              <span className='font-mono text-muted-foreground'>{c.sha}</span>{' '}
                              {c.message}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!report.changedSections?.length && (
                      <div>
                        <p className='mb-1 text-xs font-medium'>变更章节</p>
                        <div className='flex flex-wrap gap-1.5'>
                          {report.changedSections.map((s) => (
                            <Badge key={s} variant='outline' className='text-[11px]'>
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!report.impacted?.length && (
                      <div>
                        <p className='mb-1 text-xs font-medium text-red-600 dark:text-red-400'>
                          受影响端点（看板在用，需要移植 · {report.impacted.length}）
                        </p>
                        <div className='space-y-1 rounded-lg border border-red-200/70 p-2 dark:border-red-900/50'>
                          {report.impacted.map((f) => (
                            <div key={f.func} className='text-[11px] leading-snug'>
                              <span className='font-mono'>{f.func}</span>
                              {f.title ? <span className='text-muted-foreground'>（{f.title}）</span> : null}
                              {f.skillSection ? <span className='text-muted-foreground'> {f.skillSection}</span> : null}
                              <span className='ms-1 font-medium text-red-600 dark:text-red-400'>
                                → {f.javaFile}#{f.javaMethod}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!report.unknownFunctions?.length && (
                      <div>
                        <p className='mb-1 text-xs font-medium text-amber-600 dark:text-amber-400'>
                          新增/未知函数（待评估是否移植 · {report.unknownFunctions.length}）
                        </p>
                        <div className='flex flex-wrap gap-1.5'>
                          {report.unknownFunctions.map((f) => (
                            <Badge key={f} variant='outline' className='text-[11px]'>
                              {f}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!report.unported?.length && (
                      <div>
                        <p className='mb-1 text-[11px] text-muted-foreground'>
                          涉及但看板未移植的函数（无需跟随 · {report.unported.length}）
                        </p>
                        <p className='text-[11px] text-muted-foreground'>
                          {report.unported.map((f) => f.func).join('、')}
                        </p>
                      </div>
                    )}

                    {/* AI 移植建议 */}
                    <div className='space-y-2 rounded-lg border border-dashed p-2.5'>
                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <span className='flex items-center gap-1.5 text-xs font-medium'>
                          <Sparkles className='size-3.5' />
                          AI 移植建议
                          {advice?.model && (
                            <span className='text-[11px] font-normal text-muted-foreground'>
                              · {advice.model}
                            </span>
                          )}
                        </span>
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 text-xs'
                          disabled={aiMutation.isPending}
                          onClick={() => aiMutation.mutate(Boolean(advice))}
                        >
                          {aiMutation.isPending ? (
                            <Loader2 className='animate-spin' />
                          ) : (
                            <Sparkles />
                          )}
                          {advice ? '重新生成' : '生成 AI 移植建议'}
                        </Button>
                      </div>
                      <p className='text-[11px] text-muted-foreground'>
                        按模型中心「数据源同步助手」绑定模型生成，供人工参考确认，不会自动应用；同版本区间结果会缓存，重新生成才重新调用。
                      </p>
                      {aiMutation.isPending && (
                        <p className='flex items-center gap-2 text-xs text-muted-foreground'>
                          <Loader2 className='size-3.5 animate-spin' /> 正在生成建议（约 1~2 分钟）…
                        </p>
                      )}
                      {!!advice?.suggestions?.length && (
                        <div className='space-y-2'>
                          {advice.suggestions.map((s, i) => (
                            <div key={i} className='space-y-1 rounded-lg border p-2'>
                              <div className='flex flex-wrap items-center justify-between gap-1.5'>
                                <span className='text-xs font-medium'>
                                  <span className='font-mono'>{s.func}</span>
                                  {s.javaFile ? (
                                    <span className='ms-1 text-muted-foreground'>→ {s.javaFile}</span>
                                  ) : null}
                                </span>
                                {s.codeDiff && (
                                  <Button
                                    size='sm'
                                    variant='ghost'
                                    className='h-6 text-[11px]'
                                    onClick={() => copyText(s.codeDiff || '', '建议代码')}
                                  >
                                    <Copy className='size-3' />
                                    复制代码
                                  </Button>
                                )}
                              </div>
                              {s.suggestion && (
                                <p className='text-[11px] leading-relaxed text-muted-foreground'>{s.suggestion}</p>
                              )}
                              {s.codeDiff && (
                                <pre className='max-h-56 overflow-auto rounded-md bg-muted/40 p-2 font-mono text-[11px] leading-relaxed'>
                                  {s.codeDiff}
                                </pre>
                              )}
                            </div>
                          ))}
                          {advice.notice && (
                            <p className='text-[11px] text-muted-foreground'>{advice.notice}</p>
                          )}
                          <Button
                            size='sm'
                            variant='ghost'
                            className='h-7 text-[11px]'
                            onClick={() =>
                              copyText(JSON.stringify(advice.suggestions, null, 2), '建议 JSON')
                            }
                          >
                            <Copy className='size-3' />
                            复制全部建议 JSON
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            <div className='flex justify-end pt-1'>
              <Button
                size='sm'
                disabled={!updateAvailable || ackMutation.isPending}
                onClick={() => ackMutation.mutate()}
              >
                {ackMutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <CheckCheck />
                )}
                知道了（已完成同步）
              </Button>
            </div>
          </TabsContent>

          {/* ---------- 数据源健康 ---------- */}
          <TabsContent value='health' className='space-y-3'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-xs text-muted-foreground'>
                每小时自动对看板在用端点做轻量探活；连续失败 2 次判定为异常并推送告警。
                {health && (
                  <span className='ms-1'>
                    当前：
                    <span className='text-emerald-600 dark:text-emerald-400'>正常 {health.okCount}</span>
                    {health.pendingCount > 0 && <span> · 待探测 {health.pendingCount}</span>}
                    {health.unhealthyNames.length > 0 && (
                      <span className='text-red-600 dark:text-red-400'>
                        {' '}
                        · 异常 {health.unhealthyNames.length}
                      </span>
                    )}
                  </span>
                )}
              </p>
              <Button
                size='sm'
                variant='outline'
                className='h-7 text-xs'
                disabled={healthMutation.isPending}
                onClick={() => healthMutation.mutate()}
              >
                {healthMutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <HeartPulse />
                )}
                手动探活
              </Button>
            </div>

            <div className='overflow-hidden rounded-lg border'>
              <table className='w-full text-xs'>
                <thead className='bg-muted/40 text-muted-foreground'>
                  <tr>
                    <th className='px-2.5 py-2 text-left font-medium'>状态</th>
                    <th className='px-2.5 py-2 text-left font-medium'>端点</th>
                    <th className='px-2.5 py-2 text-left font-medium'>Java 文件</th>
                    <th className='px-2.5 py-2 text-right font-medium'>延迟</th>
                    <th className='px-2.5 py-2 text-left font-medium'>最后成功</th>
                    <th className='px-2.5 py-2 text-left font-medium'>失败原因</th>
                  </tr>
                </thead>
                <tbody>
                  {(health?.endpoints ?? []).map((e) => (
                    <tr key={e.name} className='border-t'>
                      <td className='px-2.5 py-2'>
                        {e.status === 'pending' ? (
                          <Badge variant='outline' className='text-[11px] text-muted-foreground'>待探测</Badge>
                        ) : e.status === 'ok' && e.healthy ? (
                          <span className='inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400'>
                            <span className='size-2 rounded-full bg-emerald-500' />正常
                          </span>
                        ) : (
                          <span className='inline-flex items-center gap-1 text-red-600 dark:text-red-400'>
                            <span className='size-2 rounded-full bg-red-500' />异常
                          </span>
                        )}
                      </td>
                      <td className='px-2.5 py-2'>
                        {e.title}
                        <span className='ms-1 font-mono text-[10px] text-muted-foreground'>{e.name}</span>
                      </td>
                      <td className='px-2.5 py-2 font-mono text-[11px] text-muted-foreground'>{e.javaFile}</td>
                      <td className='px-2.5 py-2 text-right tabular-nums'>
                        {e.status === 'pending' ? '-' : `${e.latencyMs ?? 0} ms`}
                      </td>
                      <td className='px-2.5 py-2 text-muted-foreground'>{fmtTime(e.lastOkAt)}</td>
                      <td className='max-w-40 truncate px-2.5 py-2 text-red-600 dark:text-red-400' title={e.failReason}>
                        {e.status === 'fail' ? e.failReason || '-' : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
