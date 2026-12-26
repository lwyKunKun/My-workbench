import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteKbSpaces, listKbSpaces, rebuildKbSpace } from '@/admin/pw-api/kb'
import type { KbSpace } from '@/admin/pw-api/types'
import { formatDate, statusText } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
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
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'
import { SpaceDialog } from './components/space-dialog'

export function KbSpaceManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ name: '', status: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<KbSpace | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<KbSpace | null>(null)
  const [rebuildTarget, setRebuildTarget] = useState<KbSpace | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['kbSpaces', pagination, search],
    queryFn: () =>
      listKbSpaces({
        ...pagination,
        name: search.name || undefined,
        status: search.status || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteKbSpaces(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['kbSpaces'] })
      // 删除空间会级联删其下文档，同步失效文档列表与队列状态缓存
      queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
      queryClient.invalidateQueries({ queryKey: ['kbQueueStatus'] })
    },
  })

  const rebuildMutation = useMutation({
    mutationFn: (id: number) => rebuildKbSpace(id),
    onSuccess: () => {
      toast.success('已提交重建索引,请稍后在文档页查看摄取进度')
      setRebuildTarget(null)
      queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
    },
  })

  return (
    <PageShell
      title='知识库空间'
      description='空间是检索隔离单元;切片参数修改后需重建索引'
      actions={
        <Button
          onClick={() => {
            setEditTarget(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增空间
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='空间名称'
          className='w-56'
          value={search.name}
          onChange={(e) => {
            setSearch((s) => ({ ...s, name: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.status || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, status: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-32'>
            <SelectValue placeholder='状态' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部状态</SelectItem>
            <SelectItem value='0'>正常</SelectItem>
            <SelectItem value='1'>停用</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() => {
            setSearch({ name: '', status: '' })
            setPagination({ pageNum: 1, pageSize: pagination.pageSize })
          }}
        >
          <RotateCcw />
          重置
        </Button>
        {isFetching && (
          <span className='text-xs text-muted-foreground'>刷新中...</span>
        )}
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[1100px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>名称</TableHead>
                <TableHead>描述</TableHead>
                <TableHead className='w-32'>切片 / 重叠</TableHead>
                <TableHead className='w-20'>TopK</TableHead>
                <TableHead className='w-44'>模型 / 维度</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-52 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className='font-medium'>{row.name}</TableCell>
                    <TableCell className='max-w-[240px] truncate'>
                      {row.description || '-'}
                    </TableCell>
                    <TableCell>
                      {row.chunkSize ?? '-'} / {row.chunkOverlap ?? '-'}
                    </TableCell>
                    <TableCell>{row.topK ?? '-'}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.embeddingModel || '-'} / {row.dimension ?? '-'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          row.status === '1'
                            ? 'text-muted-foreground'
                            : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {statusText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => {
                            setEditTarget(row)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className='size-3.5' />
                          编辑
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setRebuildTarget(row)}
                        >
                          <RefreshCw className='size-3.5' />
                          重建
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs text-destructive hover:text-destructive'
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className='size-3.5' />
                          删除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <ServerPagination
            total={total}
            pageNum={pagination.pageNum}
            pageSize={pagination.pageSize}
            disabled={isFetching}
            onPageChange={(pageNum) =>
              setPagination((p) => ({ ...p, pageNum }))
            }
            onPageSizeChange={(pageSize) =>
              setPagination({ pageNum: 1, pageSize })
            }
          />
        </div>
      </div>

      <SpaceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        space={editTarget}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除知识库空间'
        desc={`确定要删除空间「${deleteTarget?.name ?? ''}」吗?空间内文档、OSS 文件与向量会一并删除,且不可恢复。`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.id!)
        }
      />
      <ConfirmDialog
        open={!!rebuildTarget}
        onOpenChange={(open) => !open && setRebuildTarget(null)}
        title='重建索引'
        desc={`将清空并重新摄取空间「${rebuildTarget?.name ?? ''}」的全部文档向量。重建期间该空间问答可能暂时无结果,确定继续?`}
        confirmText='开始重建'
        isLoading={rebuildMutation.isPending}
        handleConfirm={() =>
          rebuildTarget && rebuildMutation.mutate(rebuildTarget.id!)
        }
      />
    </PageShell>
  )
}
