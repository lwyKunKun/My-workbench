import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MousePointerClick, Plus, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  activateStorage,
  deleteStorage,
  getActiveStorage,
  listStorage,
} from '@/admin/pw-api/storage'
import type { StorageConfig } from '@/admin/pw-api/types'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import { cn } from '@/admin/pw-lib/utils'
import { StorageEditPanel } from './components/storage-edit-panel'

/**
 * 对象存储设置:左侧条目列表卡片、右侧编辑卡片;条目存库、密钥存 Nacos、切换后新上传立即生效
 */
export function StorageManagement() {
  const queryClient = useQueryClient()
  /** null=未选中 'new'=新建 数字=编辑对应条目 */
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StorageConfig | null>(null)
  const [activateTarget, setActivateTarget] = useState<StorageConfig | null>(
    null
  )

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['storages'],
    queryFn: listStorage,
  })

  const { data: active } = useQuery({
    queryKey: ['storage-active'],
    queryFn: getActiveStorage,
  })

  const selectedRow =
    typeof selectedId === 'number'
      ? (rows.find((row) => row.storageId === selectedId) ?? null)
      : null

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['storages'] })
    queryClient.invalidateQueries({ queryKey: ['storage-active'] })
  }

  const activateMutation = useMutation({
    mutationFn: (storageId: number) => activateStorage(storageId),
    onSuccess: () => {
      toast.success('已切换当前存储')
      setActivateTarget(null)
      invalidateAll()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (storageId: number) => deleteStorage(storageId),
    onSuccess: (_data, storageId) => {
      toast.success('删除成功')
      if (selectedId === storageId) setSelectedId(null)
      setDeleteTarget(null)
      invalidateAll()
    },
  })

  const handleSaved = (storageName: string) => {
    if (selectedId !== 'new') return
    // 新建保存成功:拉取最新列表,按唯一名称选中新条目(与 invalidateQueries 的刷新请求去重)
    queryClient
      .fetchQuery({ queryKey: ['storages'], queryFn: listStorage })
      .then((fresh) => {
        const row = fresh.find((r) => r.storageName === storageName)
        if (row) setSelectedId(row.storageId!)
      })
  }

  return (
    <PageShell
      title='对象存储'
      description='连接信息与密钥存数据库;切换启用项后新上传立即生效'
    >
      <div className='grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(360px,2fr)_3fr]'>
        {/* 左:存储列表 */}
        <Card>
          <CardHeader className='border-b'>
            <CardAction>
              <Button size='sm' onClick={() => setSelectedId('new')}>
                <Plus />
                新建
              </Button>
            </CardAction>
            <CardTitle>存储列表</CardTitle>
            <CardDescription>
              点击卡片选中编辑;「启用中」条目即当前生效存储
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-3'>
            {active && active.source !== 'db' && (
              <div className='rounded-lg border bg-muted/30 px-3 py-2 text-xs'>
                {active.source === 'nacos-legacy' ? (
                  <span className='text-muted-foreground'>
                    当前生效:Nacos 旧版单存储
                    {active.name ? `(${active.name})` : ''},新增条目并启用后接管
                  </span>
                ) : (
                  <span className='text-destructive'>
                    {active.message ||
                      '尚未启用任何存储,新增条目并启用后新上传的文件才会写入'}
                  </span>
                )}
              </div>
            )}

            {isLoading ? (
              <p className='py-10 text-center text-sm text-muted-foreground'>
                加载中...
              </p>
            ) : rows.length === 0 ? (
              <p className='py-10 text-center text-sm text-muted-foreground'>
                暂无存储配置,点击右上角「新建」创建
              </p>
            ) : (
              rows.map((row) => (
                <div
                  key={row.storageId}
                  role='button'
                  tabIndex={0}
                  onClick={() => setSelectedId(row.storageId!)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedId(row.storageId!)
                    }
                  }}
                  className={cn(
                    'cursor-pointer rounded-lg border p-3 transition-colors hover:bg-muted/50',
                    row.active
                      ? 'border-amber-500/60 bg-amber-500/5 ring-1 ring-amber-500/40'
                      : selectedId === row.storageId
                        ? 'border-primary/60 ring-1 ring-primary/30'
                        : ''
                  )}
                >
                  <div className='flex items-center gap-1.5'>
                    <Star
                      className={cn(
                        'size-4 shrink-0',
                        row.active
                          ? 'fill-amber-500 text-amber-500'
                          : 'text-muted-foreground/40'
                      )}
                    />
                    <span className='truncate font-medium'>
                      {row.storageName}
                    </span>
                    {row.active ? (
                      <Badge className='border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'>
                        启用中
                      </Badge>
                    ) : null}
                    {row.hasSecret ? (
                      <Badge variant='secondary' className='ml-auto'>
                        密钥已配置
                      </Badge>
                    ) : (
                      <Badge
                        variant='destructive'
                        className='ml-auto'
                        title='编辑该条目并填写 Access Key / Secret Key 后保存'
                      >
                        密钥缺失
                      </Badge>
                    )}
                  </div>

                  <div className='mt-2 space-y-1 pl-5.5 text-xs text-muted-foreground'>
                    <p className='break-all'>{row.endpoint}</p>
                    <p className='break-all'>
                      桶 {row.bucketName}
                      {row.region ? ` · ${row.region}` : ''}
                    </p>
                    <p className='break-all'>
                      {row.publicRead
                        ? '公共读直链'
                        : `预签名 ${row.presignExpireMinutes} 分钟`}
                      {row.pathStyle ? ' · path-style' : ''}
                      {row.objectPrefix ? ` · 前缀 ${row.objectPrefix}` : ''}
                    </p>
                  </div>

                  <div className='mt-3 flex items-center gap-2 pl-5.5'>
                    {row.active ? (
                      <Button
                        variant='outline'
                        size='sm'
                        className='flex-1'
                        disabled
                      >
                        已激活
                      </Button>
                    ) : (
                      <Button
                        variant='outline'
                        size='sm'
                        className='flex-1'
                        onClick={(e) => {
                          e.stopPropagation()
                          setActivateTarget(row)
                        }}
                      >
                        设为激活
                      </Button>
                    )}
                    {!row.active && (
                      <Button
                        variant='ghost'
                        size='icon'
                        className='size-8 text-destructive'
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteTarget(row)
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* 右:编辑面板 */}
        {selectedId === null ? (
          <Card>
            <CardContent className='flex flex-col items-center justify-center gap-2 py-24 text-center'>
              <MousePointerClick className='size-8 text-muted-foreground/50' />
              <p className='text-sm text-muted-foreground'>
                在左侧选择一个存储进行编辑,或点击「新建」
              </p>
            </CardContent>
          </Card>
        ) : (
          <StorageEditPanel
            storage={selectedId === 'new' ? null : selectedRow}
            onSaved={handleSaved}
          />
        )}
      </div>

      <ConfirmDialog
        open={!!activateTarget}
        onOpenChange={(open) => !open && setActivateTarget(null)}
        title='切换当前存储?'
        desc={`切换后新上传的文件将写入「${activateTarget?.storageName ?? ''}」,历史文件不做迁移。`}
        confirmText='切换'
        isLoading={activateMutation.isPending}
        handleConfirm={() =>
          activateTarget && activateMutation.mutate(activateTarget.storageId!)
        }
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除存储配置?'
        desc='仅删除配置本身,不会清理该存储上的历史文件;存储名称释放后可重新使用。'
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.storageId!)
        }
      />
    </PageShell>
  )
}
