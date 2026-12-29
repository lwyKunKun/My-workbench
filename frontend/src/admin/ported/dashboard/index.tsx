import { Link } from '@/admin/compat/router'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Cpu,
  Database,
  HardDrive,
  MemoryStick,
  MonitorCog,
  RefreshCw,
  Server,
} from 'lucide-react'
import { toast } from 'sonner'
import { getServerInfo } from '@/admin/pw-api/monitor'
import { useAuthStore } from '@/admin/compat/auth-store'
import { useNoticeStore } from '@/admin/stores/notice-store'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import { Separator } from '@/admin/components/ui/separator'

/** 使用率进度条 */
function UsageBar({ value }: { value?: number }) {
  const pct = Math.min(100, Math.max(0, value ?? 0))
  const color =
    pct >= 90
      ? 'bg-destructive'
      : pct >= 70
        ? 'bg-amber-500'
        : 'bg-emerald-500'
  return (
    <div className='h-2 w-full overflow-hidden rounded-full bg-muted'>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

const quickLinks = [
  { to: '/system/user', label: '用户管理', desc: '管理登录账号' },
  { to: '/system/menu', label: '菜单管理', desc: '导航与权限' },
  { to: '/system/notice', label: '通知公告', desc: '站内信推送' },
  { to: '/system/oss', label: '文件管理', desc: 'OSS 上传下载' },
  { to: '/tool/job', label: '定时任务', desc: 'Quartz 调度' },
  { to: '/monitor/server', label: '服务监控', desc: 'CPU/内存/JVM' },
  { to: '/monitor/cache', label: '缓存监控', desc: 'Redis 信息' },
  { to: '/monitor/db', label: '数据库监控', desc: '连接池状态' },
] as const

export function Dashboard() {
  const user = useAuthStore((s) => s.auth.user)
  const online = useNoticeStore((s) => s.notice.online)

  const { data: server, isFetching, refetch } = useQuery({
    queryKey: ['server-info'],
    queryFn: getServerInfo,
    refetchInterval: 30_000,
  })

  const handleRefresh = async () => {
    await refetch()
    toast.success('已刷新')
  }

  const stats = [
    {
      title: 'CPU 使用率',
      icon: Cpu,
      value: `${server?.cpu?.total ?? 0}%`,
      desc: `${server?.cpu?.cpuNum ?? '-'} 核 · Docker 容器环境`,
      bar: <UsageBar value={server?.cpu?.total} />,
    },
    {
      title: '内存使用率',
      icon: MemoryStick,
      value: `${server?.mem?.usageRate ?? 0}%`,
      desc: `已用 ${server?.mem?.used ?? '-'} / 总量 ${server?.mem?.total ?? '-'}`,
      bar: <UsageBar value={server?.mem?.usageRate} />,
    },
    {
      title: 'JVM 使用率',
      icon: Server,
      value: `${server?.jvm?.usageRate ?? 0}%`,
      desc: `已用 ${server?.jvm?.used ?? '-'} / 最大 ${server?.jvm?.max ?? '-'}`,
      bar: <UsageBar value={server?.jvm?.usageRate} />,
    },
    {
      title: '站内信在线连接',
      icon: Activity,
      value: `${online}`,
      desc: 'WebSocket 实时连接数',
      bar: null,
    },
  ]

  return (
    <PageShell
      title={`你好,${user?.nickname ?? '管理员'}`}
      description='欢迎使用 Personal Work 管理后台'
      actions={
        <Button variant='outline' onClick={handleRefresh} disabled={isFetching}>
          <RefreshCw className={isFetching ? 'animate-spin' : ''} />
          刷新
        </Button>
      }
    >
      {/* 服务概览 */}
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        {stats.map((s) => (
          <Card key={s.title}>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{s.title}</CardTitle>
              <s.icon className='size-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{s.value}</div>
              <p
                title={s.desc}
                className='mt-1 truncate text-xs text-muted-foreground'
              >
                {s.desc}
              </p>
              {s.bar && <div className='mt-3'>{s.bar}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 主机信息 + 快捷入口 */}
      <div className='grid grid-cols-1 gap-4 lg:grid-cols-7'>
        <Card className='lg:col-span-3'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              <MonitorCog className='size-4 text-muted-foreground' />
              主机信息
            </CardTitle>
            <CardDescription>来自服务监控接口(OSHI)</CardDescription>
          </CardHeader>
          <CardContent className='space-y-1 text-sm'>
            <div className='flex justify-between py-1'>
              <span className='text-muted-foreground'>操作系统</span>
              <span>{server?.sys?.osName ?? '-'}</span>
            </div>
            <Separator />
            <div className='flex justify-between py-1'>
              <span className='text-muted-foreground'>主机名称</span>
              <span>{server?.sys?.computerName ?? '-'}</span>
            </div>
            <Separator />
            <div className='flex justify-between py-1'>
              <span className='text-muted-foreground'>主机 IP</span>
              <span className='font-mono text-xs'>
                {server?.sys?.computerIp ?? '-'}
              </span>
            </div>
            <Separator />
            <div className='flex justify-between py-1'>
              <span className='text-muted-foreground'>容器磁盘</span>
              {server?.files?.[0] ? (
                <span
                  className='max-w-60 truncate text-right text-xs'
                  title={(server.files ?? [])
                    .map(
                      (f) =>
                        `${f.dirName}：已用 ${f.used} / 共 ${f.total}（剩余 ${f.free}）`
                    )
                    .join('\n')}
                >
                  已用 {server.files[0].usageRate ?? 0}%（剩 {server.files[0].free}）
                </span>
              ) : (
                <span>-</span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className='lg:col-span-4'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              <HardDrive className='size-4 text-muted-foreground' />
              快捷入口
            </CardTitle>
            <CardDescription>常用功能一键直达</CardDescription>
          </CardHeader>
          <CardContent>
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
              {quickLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className='rounded-lg border p-3 transition-colors hover:border-primary/50 hover:bg-muted/50'
                >
                  <div className='flex items-center gap-1.5 text-sm font-medium'>
                    <Database className='size-3.5 text-muted-foreground' />
                    {l.label}
                  </div>
                  <p className='mt-1 text-xs text-muted-foreground'>{l.desc}</p>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
