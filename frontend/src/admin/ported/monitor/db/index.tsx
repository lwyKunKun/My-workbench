import { useQuery } from '@tanstack/react-query'
import { Database, Gauge, RefreshCw, Server } from 'lucide-react'
import { getDbInfo } from '@/admin/pw-api/monitor'
import { formatBytes } from '@/admin/pw-lib/format'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Badge } from '@/admin/components/ui/badge'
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

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className='flex justify-between py-1 text-sm'>
      <span className='text-muted-foreground'>{label}</span>
      <span className='max-w-[60%] truncate text-right'>{value}</span>
    </div>
  )
}

export function DbMonitor() {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['db-info'],
    queryFn: getDbInfo,
    refetchInterval: 30_000,
  })

  const pool = data?.pool
  const server = data?.server
  const activity = data?.activity ?? []

  const poolStats = [
    {
      title: '活跃连接',
      value: pool?.activeConnections ?? '-',
      desc: `空闲 ${pool?.idleConnections ?? '-'} / 总数 ${pool?.totalConnections ?? '-'}`,
      icon: Gauge,
    },
    {
      title: '等待线程',
      value: pool?.threadsAwaitingConnection ?? '-',
      desc: `最大连接 ${pool?.maximumPoolSize ?? '-'} · 最小空闲 ${pool?.minimumIdle ?? '-'}`,
      icon: Server,
    },
    {
      title: '数据库大小',
      value: server?.databaseSizeBytes != null ? formatBytes(server.databaseSizeBytes) : '-',
      desc: `当前库连接数 ${server?.connections ?? '-'}`,
      icon: Database,
    },
  ]

  return (
    <PageShell
      title='数据库监控'
      description='PostgreSQL 与 HikariCP 连接池状态(30 秒自动刷新)'
      actions={
        <Button variant='outline' onClick={() => refetch()} disabled={isFetching}>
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
          <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
            {poolStats.map((s) => (
              <Card key={s.title}>
                <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
                  <CardTitle className='text-sm font-medium'>{s.title}</CardTitle>
                  <s.icon className='size-4 text-muted-foreground' />
                </CardHeader>
                <CardContent>
                  <div className='text-2xl font-bold'>{s.value}</div>
                  <p className='mt-1 text-xs text-muted-foreground'>{s.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>连接池配置</CardTitle>
                <CardDescription>{pool?.poolName ?? 'HikariPool'}</CardDescription>
              </CardHeader>
              <CardContent>
                <InfoRow label='JDBC URL' value={
                  <span className='break-all font-mono text-xs'>
                    {pool?.jdbcUrl ?? '-'}
                  </span>
                } />
                <Separator />
                <InfoRow label='最大连接数' value={pool?.maximumPoolSize ?? '-'} />
                <Separator />
                <InfoRow label='最小空闲' value={pool?.minimumIdle ?? '-'} />
                <Separator />
                <InfoRow label='获取超时' value={
                  pool?.connectionTimeoutMs != null
                    ? `${pool.connectionTimeoutMs} ms`
                    : '-'
                } />
                <Separator />
                <InfoRow label='空闲超时' value={
                  pool?.idleTimeoutMs != null ? `${pool.idleTimeoutMs} ms` : '-'
                } />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='text-base'>服务器信息</CardTitle>
                <CardDescription>当前库与共享实例（含其他租户）分开统计</CardDescription>
              </CardHeader>
              <CardContent>
                <InfoRow label='版本' value={server?.version ?? '-'} />
                <Separator />
                <InfoRow label='数据库' value={server?.database ?? '-'} />
                <Separator />
                <InfoRow label='数据库大小' value={
                  server?.databaseSizeBytes != null
                    ? `${formatBytes(server.databaseSizeBytes)} (${server.databaseSizeBytes} B)`
                    : '-'
                } />
                <Separator />
                <InfoRow
                  label='当前库连接数'
                  value={
                    <span title={`仅统计 ${server?.database ?? '当前库'} 的会话，与下方会话活动一致`}>
                      {server?.connections ?? '-'}
                    </span>
                  }
                />
                <Separator />
                <InfoRow
                  label='实例总连接数'
                  value={
                    <span title='SQLPub 共享实例当前全部客户端连接数（含其他租户数据库）'>
                      {server?.instanceConnections ?? '-'}
                    </span>
                  }
                />
                <Separator />
                <InfoRow
                  label='实例连接上限'
                  value={
                    <span title='PostgreSQL max_connections：整个 SQLPub 共享实例允许的最大连接数'>
                      {server?.maxConnections ?? '-'}
                    </span>
                  }
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className='text-base'>会话活动</CardTitle>
              <CardDescription>当前库会话按状态统计（与上方当前库连接数一致）</CardDescription>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                  暂无活动会话
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>状态</TableHead>
                      <TableHead className='w-32'>会话数</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activity.map((a) => (
                      <TableRow key={a.state}>
                        <TableCell>
                          <Badge variant='secondary'>{a.state || '-'}</Badge>
                        </TableCell>
                        <TableCell>{a.count ?? 0}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </PageShell>
  )
}
