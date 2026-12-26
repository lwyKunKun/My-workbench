import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Database, KeyRound, RefreshCw } from 'lucide-react'
import {
  getCacheInfo,
  getCacheKeys,
  getCacheNames,
  getCacheValue,
} from '@/admin/pw-api/monitor'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { ScrollArea } from '@/admin/components/ui/scroll-area'
import { Separator } from '@/admin/components/ui/separator'
import { cn } from '@/admin/pw-lib/utils'

function prettyValue(value: unknown): string {
  if (value === null || value === undefined) return '-'
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function CacheMonitor() {
  const [cacheName, setCacheName] = useState('')
  const [selectedKey, setSelectedKey] = useState('')

  const { data: infoData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['cache-info'],
    queryFn: getCacheInfo,
  })

  const { data: names } = useQuery({
    queryKey: ['cache-names'],
    queryFn: getCacheNames,
  })

  const { data: keys, isFetching: keysLoading } = useQuery({
    queryKey: ['cache-keys', cacheName],
    queryFn: () => getCacheKeys(cacheName),
    enabled: !!cacheName,
  })

  const valueMutation = useMutation({
    mutationFn: ({ name, key }: { name: string; key: string }) =>
      getCacheValue(name, key),
    onSuccess: (_data, vars) => {
      setSelectedKey(vars.key)
    },
  })

  const infoEntries = Object.entries(infoData?.info ?? {})

  return (
    <PageShell
      title='缓存监控'
      description='Redis 运行信息与键值浏览'
      actions={
        <Button variant='outline' onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? 'animate-spin' : ''} />
          刷新
        </Button>
      }
    >
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Card>
          <CardHeader className='pb-2'>
            <CardTitle className='flex items-center gap-2 text-sm font-medium'>
              <Database className='size-4 text-muted-foreground' />
              键总数 (dbSize)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold'>{infoData?.dbSize ?? '-'}</div>
          </CardContent>
        </Card>
        <Card className='sm:col-span-2 lg:col-span-3'>
          <CardHeader className='pb-2'>
            <CardTitle className='text-sm font-medium'>关键指标</CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4'>
            {(['redis_version', 'used_memory_human', 'connected_clients', 'uptime_in_days'] as const).map(
              (k) => (
                <div key={k}>
                  <p className='truncate text-xs text-muted-foreground'>
                    {k.replace(/_/g, ' ')}
                  </p>
                  <p className='font-medium'>
                    {infoData?.info?.[k] ?? '-'}
                  </p>
                </div>
              )
            )}
          </CardContent>
        </Card>
      </div>

      <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle className='text-base'>Redis INFO</CardTitle>
            <CardDescription>完整运行信息</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className='text-sm text-muted-foreground'>加载中...</p>
            ) : (
              <ScrollArea className='h-72'>
                <div className='grid grid-cols-1 gap-x-6 sm:grid-cols-2'>
                  {infoEntries.map(([k, v], idx) => (
                    <div key={k}>
                      <div className='flex justify-between py-1 text-xs'>
                        <span className='truncate text-muted-foreground'>{k}</span>
                        <span className='max-w-[50%] truncate font-mono'>{v}</span>
                      </div>
                      {idx < infoEntries.length - 1 && <Separator />}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-center justify-between'>
            <div>
              <CardTitle className='flex items-center gap-2 text-base'>
                <KeyRound className='size-4 text-muted-foreground' />
                缓存键浏览
              </CardTitle>
              <CardDescription>按缓存名浏览键并查看值</CardDescription>
            </div>
            <Select
              value={cacheName}
              onValueChange={(v) => {
                setCacheName(v)
                setSelectedKey('')
              }}
            >
              <SelectTrigger className='w-40'>
                <SelectValue placeholder='选择缓存名' />
              </SelectTrigger>
              <SelectContent>
                {Object.keys(names ?? {}).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {!cacheName ? (
              <p className='py-12 text-center text-sm text-muted-foreground'>
                请先选择缓存名称
              </p>
            ) : keysLoading ? (
              <p className='py-12 text-center text-sm text-muted-foreground'>
                加载中...
              </p>
            ) : (keys ?? []).length === 0 ? (
              <p className='py-12 text-center text-sm text-muted-foreground'>
                该缓存下暂无键
              </p>
            ) : (
              <ScrollArea className='h-72'>
                <div className='space-y-1'>
                  {(keys ?? []).map((key) => (
                    <button
                      key={key}
                      type='button'
                      onClick={() => {
                        // 先切换选中键并清掉上一个键的旧值，避免新值返回前弹窗张冠李戴
                        setSelectedKey(key)
                        valueMutation.reset()
                        valueMutation.mutate({ name: cacheName, key })
                      }}
                      className={cn(
                        'block w-full truncate rounded px-2 py-1.5 text-start font-mono text-xs hover:bg-muted',
                        selectedKey === key && 'bg-muted font-medium'
                      )}
                      title={key}
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            )}
            <p className='mt-2 text-xs text-muted-foreground'>
              共 {(keys ?? []).length} 个键,点击查看值
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={!!selectedKey}
        onOpenChange={(open) => !open && setSelectedKey('')}
      >
        <DialogContent className='max-h-[80svh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle className='break-all font-mono text-sm'>
              {selectedKey}
            </DialogTitle>
            <DialogDescription>缓存键的值</DialogDescription>
          </DialogHeader>
          <pre className='rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
            {valueMutation.data === undefined
              ? valueMutation.isPending
                ? '加载中...'
                : '-'
              : prettyValue(valueMutation.data)}
          </pre>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
