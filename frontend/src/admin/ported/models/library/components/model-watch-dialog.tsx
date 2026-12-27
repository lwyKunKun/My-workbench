import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Radar, RefreshCw, Send } from 'lucide-react'
import { toast } from 'sonner'
import type { AiProvider } from '@/admin/pw-api/ai-models'
import {
  getModelWatchOverview,
  ignoreModelRelease,
  importModelRelease,
  listModelReleases,
  markModelReleasesRead,
  runModelWatchCheck,
  sendModelWatchTestPush,
  updateModelWatchConfig,
  type ModelRelease,
} from '@/admin/pw-api/model-watch'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Switch } from '@/admin/components/ui/switch'
import { cn } from '@/admin/pw-lib/utils'

interface ModelWatchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  providers: AiProvider[]
}

type StatusFilter = 'all' | 'unhandled' | 'imported' | 'ignored'

const INTERVAL_OPTIONS = [
  { value: '1', label: '每 1 小时' },
  { value: '3', label: '每 3 小时' },
  { value: '6', label: '每 6 小时' },
  { value: '12', label: '每 12 小时' },
  { value: '24', label: '每天一次' },
]

const FILTER_LABELS: Record<StatusFilter, string> = {
  all: '全部',
  unhandled: '未接入',
  imported: '已入库',
  ignored: '已忽略',
}

const STATUS_BADGE: Record<string, { text: string; cls: string }> = {
  new: {
    text: '新发布',
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  baseline: {
    text: '存量未接入',
    cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400',
  },
  imported: {
    text: '已入库',
    cls: 'border-border bg-muted/50 text-muted-foreground',
  },
  ignored: {
    text: '已忽略',
    cls: 'border-border bg-muted/30 text-muted-foreground',
  },
}

function formatContext(ctx?: number | null): string | null {
  if (ctx == null || ctx <= 0) return null
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
  if (ctx >= 1_000_000) return `${fmt(ctx / 1_000_000)}M 上下文`
  if (ctx >= 1000) return `${fmt(ctx / 1000)}K 上下文`
  return `${ctx} token 上下文`
}

function formatTime(value?: string | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

export function ModelWatchDialog({
  open,
  onOpenChange,
  providers,
}: ModelWatchDialogProps) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  // 本地表单状态：每次打开弹窗时从服务端配置同步一次，避免操作按钮覆盖未保存输入
  const [enabled, setEnabled] = useState(true)
  const [intervalHours, setIntervalHours] = useState('6')
  const [selectedCodes, setSelectedCodes] = useState<string[]>([])
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [clearSecret, setClearSecret] = useState(false)
  const syncedOpenRef = useRef(false)

  const overviewQuery = useQuery({
    queryKey: ['modelWatchOverview'],
    queryFn: getModelWatchOverview,
    enabled: open,
  })

  useEffect(() => {
    if (!open) {
      syncedOpenRef.current = false
      return
    }
    if (!overviewQuery.data || syncedOpenRef.current) return
    const c = overviewQuery.data.config
    setEnabled(c.enabled)
    setIntervalHours(String(c.intervalHours || 6))
    setSelectedCodes(c.providerCodes ?? [])
    setWebhookUrl(c.webhookUrl ?? '')
    setWebhookSecret('')
    setClearSecret(false)
    syncedOpenRef.current = true
  }, [open, overviewQuery.data])

  const releasesQuery = useQuery({
    queryKey: ['modelWatchReleases', statusFilter],
    queryFn: () =>
      listModelReleases({
        status: statusFilter === 'all' ? '' : statusFilter,
        pageNum: 1,
        pageSize: 100,
      }),
    enabled: open,
  })

  const invalidateWatch = () => {
    void queryClient.invalidateQueries({ queryKey: ['modelWatchOverview'] })
    void queryClient.invalidateQueries({ queryKey: ['modelWatchReleases'] })
    void queryClient.invalidateQueries({ queryKey: ['modelWatchUnread'] })
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      updateModelWatchConfig({
        enabled,
        intervalHours: Number(intervalHours),
        providerCodes: selectedCodes,
        webhookUrl: webhookUrl.trim(),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        ...(clearSecret ? { clearWebhookSecret: true } : {}),
      }),
    onSuccess: (res) => {
      toast.success('监控设置已保存')
      setWebhookSecret('')
      setClearSecret(false)
      setWebhookUrl(res.config.webhookUrl)
      void queryClient.invalidateQueries({ queryKey: ['modelWatchOverview'] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '保存失败'),
  })

  const checkMutation = useMutation({
    mutationFn: runModelWatchCheck,
    onSuccess: (res) => {
      if (res.newCount > 0) {
        toast.success(`发现 ${res.newCount} 个新模型，已推送通知`)
      } else {
        toast.info(res.summary)
      }
      invalidateWatch()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '检查失败'),
  })

  const importMutation = useMutation({
    mutationFn: importModelRelease,
    onSuccess: (res, id) => {
      toast.success(
        res.alreadyExisted
          ? '模型库中已存在该模型，已标记为已入库'
          : `已加入模型库：${res.release.modelKey}`
      )
      void id
      void queryClient.invalidateQueries({ queryKey: ['aiModels'] })
      void queryClient.invalidateQueries({ queryKey: ['aiProviders'] })
      invalidateWatch()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '加入模型库失败'),
  })

  const ignoreMutation = useMutation({
    mutationFn: ignoreModelRelease,
    onSuccess: () => {
      toast.success('已忽略，后续不再重复推送该模型')
      invalidateWatch()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '操作失败'),
  })

  const markAllMutation = useMutation({
    mutationFn: () => markModelReleasesRead({ all: true }),
    onSuccess: () => invalidateWatch(),
  })

  const testPushMutation = useMutation({
    mutationFn: () =>
      sendModelWatchTestPush({
        webhookUrl: webhookUrl.trim(),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
      }),
    onSuccess: (res) => {
      if (res.webhookError) toast.error(res.message)
      else toast.success(res.message)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '测试推送失败'),
  })

  const chatProviders = providers.filter(
    (p) => p.protocol === 'openai-chat' && p.status === '0'
  )
  const overview = overviewQuery.data
  const counts = overview?.counts
  const rows = releasesQuery.data?.rows ?? []

  const toggleProvider = (code: string, checked: boolean) => {
    setSelectedCodes((prev) =>
      checked ? Array.from(new Set([...prev, code])) : prev.filter((c) => c !== code)
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[880px]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <Radar className='size-4' />
            模型上新监控
          </DialogTitle>
          <DialogDescription>
            定时巡检供应商官方模型目录（/models），发现新发布模型时推送到右上角铃铛（可配置外部
            Webhook），支持一键加入模型库。
          </DialogDescription>
        </DialogHeader>

        {/* 监控设置卡片 */}
        <div className='space-y-3 rounded-xl border border-border bg-muted/20 p-4'>
          <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
            <div className='flex items-center gap-2'>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
              <span className='text-sm font-medium'>自动定时巡检</span>
            </div>
            <div className='flex items-center gap-2'>
              <span className='text-xs text-muted-foreground'>巡检频率</span>
              <Select value={intervalHours} onValueChange={setIntervalHours}>
                <SelectTrigger className='h-8 w-[120px]'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVAL_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='flex flex-wrap items-center gap-3'>
              <span className='text-xs text-muted-foreground'>监控供应商</span>
              {chatProviders.map((p) => (
                <label
                  key={p.code}
                  className='flex cursor-pointer items-center gap-1.5 text-xs text-foreground'
                >
                  <Checkbox
                    checked={selectedCodes.includes(p.code)}
                    onCheckedChange={(v) => toggleProvider(p.code, v === true)}
                  />
                  {p.displayName}
                </label>
              ))}
              {chatProviders.length === 0 && (
                <span className='text-xs text-muted-foreground'>暂无启用的对话供应商</span>
              )}
            </div>
          </div>

          <div className='grid grid-cols-1 gap-2 sm:grid-cols-5'>
            <Input
              className='sm:col-span-3'
              placeholder='外部推送 Webhook（可选）：飞书/企微/钉钉机器人或 Bark 地址，留空仅站内推送'
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
            <div className='flex items-center gap-2 sm:col-span-2'>
              <Input
                type='password'
                autoComplete='off'
                placeholder={
                  overview?.config.webhookSecretSet
                    ? '加签 secret 已设置（输入新值以修改）'
                    : '加签 secret（可选，飞书/钉钉用）'
                }
                value={webhookSecret}
                onChange={(e) => {
                  setWebhookSecret(e.target.value)
                  if (e.target.value) setClearSecret(false)
                }}
              />
              {overview?.config.webhookSecretSet && (
                <label className='flex shrink-0 cursor-pointer items-center gap-1 text-[11px] text-muted-foreground'>
                  <Checkbox
                    checked={clearSecret}
                    onCheckedChange={(v) => setClearSecret(v === true)}
                  />
                  清除
                </label>
              )}
            </div>
          </div>

          <div className='flex flex-wrap items-center justify-between gap-3 pt-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='sm'
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending && <Loader2 className='animate-spin' />}
                保存设置
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => checkMutation.mutate()}
                disabled={checkMutation.isPending}
              >
                {checkMutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <RefreshCw />
                )}
                立即检查
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => testPushMutation.mutate()}
                disabled={testPushMutation.isPending}
              >
                {testPushMutation.isPending ? (
                  <Loader2 className='animate-spin' />
                ) : (
                  <Send />
                )}
                测试推送
              </Button>
            </div>
            <p className='text-[11px] text-muted-foreground'>
              上次检查：{formatTime(overview?.config.lastCheckTime)}
              {overview?.config.lastStatus ? ` · ${overview.config.lastStatus}` : ''}
            </p>
          </div>
          <p className='text-[11px] leading-relaxed text-muted-foreground'>
            说明：首次巡检某供应商时只静默建立基线（不弹推送），存量未接入模型标为「存量未接入」列在下方供一键入库；之后新出现的模型才会实时推送。「测试推送」按上方输入框的地址测试（改完地址不点保存也能测）。
          </p>
        </div>

        {/* 记录筛选与列表 */}
        <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
          <div className='flex flex-wrap items-center gap-1'>
            {(Object.keys(FILTER_LABELS) as StatusFilter[]).map((key) => {
              const count = counts?.[key]
              return (
                <button
                  key={key}
                  type='button'
                  onClick={() => setStatusFilter(key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs transition-colors',
                    statusFilter === key
                      ? 'bg-foreground font-medium text-background'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {FILTER_LABELS[key]}
                  {count != null ? ` (${count})` : ''}
                </button>
              )
            })}
          </div>
          {(overview?.unreadCount ?? 0) > 0 && (
            <Button
              size='sm'
              variant='ghost'
              className='h-7 text-xs'
              onClick={() => markAllMutation.mutate()}
              disabled={markAllMutation.isPending}
            >
              全部标为已读（{overview?.unreadCount} 条未读）
            </Button>
          )}
        </div>

        <div className='max-h-[360px] space-y-2 overflow-y-auto pr-1'>
          {releasesQuery.isLoading ? (
            <div className='flex h-28 items-center justify-center text-sm text-muted-foreground'>
              <Loader2 className='size-4 animate-spin' />
            </div>
          ) : rows.length === 0 ? (
            <div className='flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground'>
              暂无记录，可点击上方「立即检查」扫描供应商最新模型目录
            </div>
          ) : (
            rows.map((r) => (
              <ReleaseRow
                key={r.id}
                item={r}
                importing={importMutation.isPending && importMutation.variables === r.id}
                ignoring={ignoreMutation.isPending && ignoreMutation.variables === r.id}
                onImport={() => importMutation.mutate(r.id)}
                onIgnore={() => ignoreMutation.mutate(r.id)}
              />
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ReleaseRow({
  item,
  importing,
  ignoring,
  onImport,
  onIgnore,
}: {
  item: ModelRelease
  importing: boolean
  ignoring: boolean
  onImport: () => void
  onIgnore: () => void
}) {
  const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.baseline
  const unread = item.readFlag === '0'
  const metaParts = [
    formatContext(item.contextLength),
    item.abilitySummary || null,
    `发现于 ${formatTime(item.firstSeenAt)}`,
  ].filter(Boolean)

  return (
    <div className='flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5'>
      <div className='min-w-0 space-y-1'>
        <div className='flex flex-wrap items-center gap-2'>
          {unread && (
            <span
              className='size-2 shrink-0 rounded-full bg-destructive'
              title='未读'
            />
          )}
          <span className='text-sm font-medium'>{item.displayName || item.modelKey}</span>
          <span className='font-mono text-xs text-muted-foreground'>{item.modelKey}</span>
          <span className='rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground'>
            {item.providerName}
          </span>
          <span className={cn('rounded border px-1.5 py-0.5 text-[11px]', badge.cls)}>
            {badge.text}
          </span>
        </div>
        <p className='text-xs text-muted-foreground'>{metaParts.join(' · ')}</p>
      </div>
      <div className='flex shrink-0 items-center gap-1.5'>
        {item.status !== 'imported' && (
          <>
            <Button
              size='sm'
              variant={item.status === 'ignored' ? 'outline' : 'default'}
              className='h-8'
              onClick={onImport}
              disabled={importing || ignoring}
            >
              {importing && <Loader2 className='animate-spin' />}
              加入模型库
            </Button>
            {item.status !== 'ignored' && (
              <Button
                size='sm'
                variant='ghost'
                className='h-8 text-muted-foreground'
                onClick={onIgnore}
                disabled={importing || ignoring}
              >
                忽略
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
