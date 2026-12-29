import { useQuery } from '@tanstack/react-query'
import { Cpu, HardDrive, MemoryStick, RefreshCw, Server } from 'lucide-react'
import { getServerInfo } from '@/admin/pw-api/monitor'
import { formatDate } from '@/admin/pw-lib/format'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import { Separator } from '@/admin/components/ui/separator'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import { PageShell } from '@/admin/components/layout/page-shell'

function UsageBar({ value }: { value?: number }) {
  const pct = Math.min(100, Math.max(0, value ?? 0))
  const color =
    pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <div className='h-2 w-full overflow-hidden rounded-full bg-muted'>
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}


function InfoRow({
  label,
  value,
  titleText,
  wrap = false,
}: {
  label: string
  value: React.ReactNode
  titleText?: string
  wrap?: boolean
}) {
  const text =
    titleText ?? (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined)
  return (
    <div className='flex items-start justify-between gap-3 py-1 text-sm'>
      <span className='shrink-0 text-muted-foreground'>{label}</span>
      <span
        title={text}
        className={
          wrap
            ? 'break-all text-right text-xs leading-5'
            : 'max-w-[60%] truncate text-right'
        }
      >
        {value}
      </span>
    </div>
  )
}

export function ServerMonitor() {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['server-info'],
    queryFn: getServerInfo,
    refetchInterval: 30_000,
  })

  const cpu = data?.cpu
  const mem = data?.mem
  const jvm = data?.jvm
  const sys = data?.sys

  return (
    <PageShell
      title='服务监控'
      description='Docker 容器环境 · CPU/内存/JVM/磁盘实时状态（30 秒自动刷新）'
      actions={
        <Button
          variant='outline'
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={isFetching ? 'animate-spin' : ''} />
          刷新
        </Button>
      }
    >
      {isLoading ? (
        <div className='flex h-40 items-center justify-center text-sm text-muted-foreground'>
          加载中...
        </div>
      ) : (
        <>
          <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-sm font-medium'>
                  <Cpu className='size-4 text-muted-foreground' />
                  CPU
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className='text-2xl font-bold'>{cpu?.total ?? 0}%</div>
                <div className='mt-3'>
                  <UsageBar value={cpu?.total} />
                </div>
                <p className='mt-2 flex flex-wrap gap-x-1 text-xs text-muted-foreground'>
                  <span className='whitespace-nowrap'>{cpu?.cpuNum ?? '-'} 核</span>
                  <span>·</span>
                  <span className='whitespace-nowrap'>用户 {cpu?.used ?? 0}%</span>
                  <span>·</span>
                  <span className='whitespace-nowrap'>系统 {cpu?.sys ?? 0}%</span>
                  <span>·</span>
                  <span className='whitespace-nowrap'>空闲 {cpu?.free ?? 0}%</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-sm font-medium'>
                  <MemoryStick className='size-4 text-muted-foreground' />
                  内存
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className='text-2xl font-bold'>{mem?.usageRate ?? 0}%</div>
                <div className='mt-3'>
                  <UsageBar value={mem?.usageRate} />
                </div>
                <p className='mt-2 flex flex-wrap gap-x-1 text-xs text-muted-foreground'>
                  <span className='whitespace-nowrap'>总量 {mem?.total ?? '-'}</span>
                  <span>·</span>
                  <span className='whitespace-nowrap'>已用 {mem?.used ?? '-'}</span>
                  <span>·</span>
                  <span className='whitespace-nowrap'>可用 {mem?.free ?? '-'}</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-sm font-medium'>
                  <Server className='size-4 text-muted-foreground' />
                  JVM
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className='text-2xl font-bold'>{jvm?.usageRate ?? 0}%</div>
                <div className='mt-3'>
                  <UsageBar value={jvm?.usageRate} />
                </div>
                <p className='mt-2 text-xs text-muted-foreground'>
                  已用 {jvm?.used ?? '-'} / 最大 {jvm?.max ?? '-'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-sm font-medium'>
                  <HardDrive className='size-4 text-muted-foreground' />
                  磁盘
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-2.5'>
                {(data?.files ?? []).map((f) => (
                  <div key={f.dirName}>
                    <div className='flex items-center justify-between gap-3 text-xs'>
                      <span
                        className='min-w-0 flex-1 truncate'
                        title={`${f.scope === 'mac' ? 'Mac 挂载盘（Mac 本机磁盘）' : '容器系统盘'}：${f.dirName ?? ''}`}
                      >
                        {f.scope === 'mac' ? 'Mac 挂载盘' : '容器系统盘 (/)'}
                      </span>
                      <span className='shrink-0 whitespace-nowrap text-muted-foreground'>
                        {f.usageRate ?? 0}% · 剩 {f.free}
                      </span>
                    </div>
                    <div className='mt-1'>
                      <UsageBar value={f.usageRate} />
                    </div>
                  </div>
                ))}
                {(data?.files ?? []).length === 0 && (
                  <p className='text-xs text-muted-foreground'>-</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>运行环境信息</CardTitle>
                <CardDescription>Docker 容器主机与操作系统参数</CardDescription>
              </CardHeader>
              <CardContent>
                <InfoRow label='运行环境' value='Docker 容器' />
                <Separator />
                <InfoRow label='操作系统' value={sys?.osName ?? '-'} wrap />
                <Separator />
                <InfoRow label='系统架构' value={sys?.osArch ?? '-'} />
                <Separator />
                <InfoRow label='容器主机名' value={sys?.computerName ?? '-'} />
                <Separator />
                <InfoRow
                  label='容器 IP'
                  value={
                    <span className='font-mono text-xs'>
                      {sys?.computerIp ?? '-'}
                    </span>
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-base'>JVM 内存</CardTitle>
                <CardDescription>使用率 = 已用堆 ÷ 最大堆</CardDescription>
              </CardHeader>
              <CardContent>
                <InfoRow label='最大堆内存' value={jvm?.max ?? '-'} />
                <Separator />
                <InfoRow label='已用堆内存' value={jvm?.used ?? '-'} />
                <Separator />
                <InfoRow label='剩余可用堆' value={jvm?.maxFree ?? '-'} />
                <Separator />
                <InfoRow
                  label='当前已分配堆'
                  value={jvm?.total ?? '-'}
                  titleText='JVM 当前已向系统申请的堆大小，运行中会按需扩容，最大不超过最大堆'
                />
                <Separator />
                <InfoRow
                  label='JVM 运行时长'
                  value={
                    jvm?.startTime
                      ? `${jvm.runDuration ?? '-'}（启动于 ${formatDate(jvm.startTime)}）`
                      : (jvm?.runDuration ?? '-')
                  }
                  wrap
                />
                <Separator />
                <InfoRow label='Java 版本' value={jvm?.javaVersion ?? '-'} />
                <Separator />
                <InfoRow label='JAVA_HOME' value={jvm?.javaHome ?? '-'} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className='text-base'>磁盘详情</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>挂载位置</TableHead>
                    <TableHead>磁盘来源</TableHead>
                    <TableHead>文件系统</TableHead>
                    <TableHead>总容量</TableHead>
                    <TableHead>已用</TableHead>
                    <TableHead>可用</TableHead>
                    <TableHead className='w-40'>使用率</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.files ?? []).map((f) => (
                    <TableRow key={f.dirName}>
                      <TableCell className='max-w-56 truncate font-medium' title={f.dirName}>
                        {f.dirName}
                      </TableCell>
                      <TableCell>
                        {f.scope === 'mac' ? 'Mac 挂载目录' : 'Docker 容器盘'}
                      </TableCell>
                      <TableCell>{f.fsDesc ?? f.sysTypeName ?? '-'}</TableCell>
                      <TableCell>{f.total}</TableCell>
                      <TableCell>{f.used}</TableCell>
                      <TableCell>{f.free}</TableCell>
                      <TableCell>
                        <div className='flex items-center gap-2'>
                          <UsageBar value={f.usageRate} />
                          <span className='w-12 text-xs'>
                            {f.usageRate ?? 0}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </PageShell>
  )
}
