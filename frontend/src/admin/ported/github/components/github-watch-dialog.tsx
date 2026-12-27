import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing, Loader2, RefreshCw, Send } from 'lucide-react'
import { toast } from 'sonner'
import {
  getGitHubWatchOverview,
  runGitHubWatchCheck,
  sendGitHubWatchTestPush,
  updateGitHubWatchConfig,
} from '@/admin/pw-api/github-watch'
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

interface GitHubWatchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const INTERVAL_OPTIONS = [
  { value: '1', label: '每 1 分钟' },
  { value: '5', label: '每 5 分钟' },
  { value: '10', label: '每 10 分钟' },
  { value: '15', label: '每 15 分钟' },
  { value: '30', label: '每 30 分钟' },
  { value: '60', label: '每 1 小时' },
]

function formatTime(value?: string | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

export function GitHubWatchDialog({ open, onOpenChange }: GitHubWatchDialogProps) {
  const queryClient = useQueryClient()
  const [enabled, setEnabled] = useState(true)
  const [intervalMinutes, setIntervalMinutes] = useState('10')
  const [githubToken, setGithubToken] = useState('')
  const [clearToken, setClearToken] = useState(false)
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [clearSecret, setClearSecret] = useState(false)
  const syncedOpenRef = useRef(false)

  const overviewQuery = useQuery({
    queryKey: ['githubWatchOverview'],
    queryFn: getGitHubWatchOverview,
    enabled: open,
  })

  useEffect(() => {
    if (!open) {
      syncedOpenRef.current = false
      return
    }
    const cfg = overviewQuery.data?.config
    if (cfg && !syncedOpenRef.current) {
      syncedOpenRef.current = true
      setEnabled(cfg.enabled)
      setIntervalMinutes(String(cfg.intervalMinutes ?? 10))
      setGithubToken('')
      setClearToken(false)
      setWebhookUrl(cfg.webhookUrl ?? '')
      setWebhookSecret('')
      setClearSecret(false)
    }
  }, [open, overviewQuery.data])

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['githubWatchOverview'] })
    void queryClient.invalidateQueries({ queryKey: ['githubRepos'] })
    void queryClient.invalidateQueries({ queryKey: ['notices'] })
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      updateGitHubWatchConfig({
        enabled,
        intervalMinutes: Number(intervalMinutes),
        webhookUrl: webhookUrl.trim(),
        ...(githubToken.trim() ? { githubToken: githubToken.trim() } : {}),
        ...(clearToken ? { clearGithubToken: true } : {}),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        ...(clearSecret ? { clearWebhookSecret: true } : {}),
      }),
    onSuccess: () => {
      toast.success('监控设置已保存')
      setGithubToken('')
      setClearToken(false)
      setWebhookSecret('')
      setClearSecret(false)
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '保存失败'),
  })

  const checkMutation = useMutation({
    mutationFn: runGitHubWatchCheck,
    onSuccess: (res) => {
      if (res.rateLimited) toast.warning(res.summary || '接口配额限流中')
      else if (res.skipped) toast.info(res.summary || '已跳过本次检查')
      else if (res.failCount) toast.warning(res.summary || '部分仓库检查失败')
      else toast.success(res.summary || '检查完成')
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '检查失败'),
  })

  const testPushMutation = useMutation({
    mutationFn: () =>
      sendGitHubWatchTestPush({
        webhookUrl: webhookUrl.trim(),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
      }),
    onSuccess: (res) => {
      if (res.webhookError) toast.error(res.message)
      else toast.success(res.message)
      invalidateAll()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : '测试推送失败'),
  })

  const overview = overviewQuery.data
  const watchedCount = overview?.watchedCount ?? 0
  const totalCount = overview?.totalCount ?? 0
  const rateLimitResetAt = overview?.config.rateLimitResetAt
  const isRateLimiting = Boolean(
    rateLimitResetAt && new Date(rateLimitResetAt).getTime() > Date.now(),
  )
  const lastStatus = overview?.config.lastStatus ?? ''
  const hasFailure =
    (lastStatus.includes('失败 ') && !lastStatus.includes('失败 0')) || isRateLimiting

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[760px]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <BellRing className='size-4' />
            GitHub 作者更新监控
          </DialogTitle>
          <DialogDescription>
            定时巡检已收藏仓库的 Release 发版与默认分支新提交，发现更新时推送到右上角铃铛与通知公告列表（可配置外部 Webhook）。
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 rounded-xl border border-border bg-muted/20 p-4'>
          <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
            <div className='flex items-center gap-2'>
              <Switch
                checked={enabled}
                onCheckedChange={setEnabled}
                aria-label='自动定时巡检'
              />
              <span className='text-sm font-medium'>自动定时巡检</span>
            </div>
            <div className='flex items-center gap-2'>
              <span className='text-xs text-muted-foreground'>巡检频率</span>
              <Select value={intervalMinutes} onValueChange={setIntervalMinutes}>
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
            <span className='text-xs text-muted-foreground'>
              已开启仓库监控 {watchedCount} / {totalCount} 个
            </span>
          </div>

          <div className='space-y-2'>
            <div className='flex items-center gap-2'>
              <Input
                type='password'
                autoComplete='off'
                placeholder={
                  overview?.config.githubTokenSet
                    ? 'GitHub Token 已配置（输入新 Token 覆盖，或勾选右侧清除）'
                    : 'GitHub Token（可选，只读权限即可）：提升 API 限额至 5000 次/小时并支持私有仓库'
                }
                value={githubToken}
                onChange={(e) => {
                  setGithubToken(e.target.value)
                  if (e.target.value) setClearToken(false)
                }}
              />
              {overview?.config.githubTokenSet && (
                <label className='flex shrink-0 cursor-pointer items-center gap-1 text-xs text-muted-foreground'>
                  <Checkbox
                    checked={clearToken}
                    onCheckedChange={(v) => setClearToken(v === true)}
                  />
                  清除 Token
                </label>
              )}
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
                      ? '加签 secret 已设置（输入新值修改）'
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
            </p>
          </div>
          {isRateLimiting && rateLimitResetAt && (
            <div className='rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'>
              GitHub 接口配额限流保护中，定时巡检已自动暂停，预计于{' '}
              <span className='font-medium'>{formatTime(rateLimitResetAt)}</span>{' '}
              自动恢复并补跑。如需立即解除，可在上方填入 GitHub Token 并保存（独立 5000 次/小时额度）。
            </div>
          )}
          {overview?.config.lastStatus && (
            <p className={hasFailure ? 'text-xs text-amber-600 dark:text-amber-400' : 'text-[11px] text-muted-foreground'}>
              最近结果：{overview.config.lastStatus}
            </p>
          )}
          <p className='text-[11px] leading-relaxed text-muted-foreground'>
            规则说明：① 首次纳入监控的仓库只静默记录当前最新版本与提交作为基线，不推送历史动态；② 同一周期多个新提交合并成一条摘要推送，若同轮既有发版又有新提交则合并进一条发版通知；③
            仓库没变化时走 ETag 304 不占 GitHub API 配额；匿名模式每小时 60 次按公网出口 IP 共享（手动「刷新远端信息」、本机其他工具调用 GitHub 也会占用），触发限流会自动熔断并在重置后补跑；④
            每个仓库的监控开关和关注类型（发版+提交 / 仅发版 / 仅提交）可在列表「更新订阅」列直接修改；⑤「测试推送」按当前输入框的地址测试，不保存也能测。
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
