import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteDevTemplate, listDevTemplate } from '@/admin/pw-api/dev-template'
import type { DevTemplate } from '@/admin/pw-api/types'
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
import { TemplateDetailDialog } from './components/template-detail-dialog'
import { TemplateDialog } from './components/template-dialog'

export function DevTemplateManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ title: '', status: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DevTemplate | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['devTemplates', pagination, search],
    queryFn: () =>
      listDevTemplate({
        ...pagination,
        title: search.title || undefined,
        status: search.status || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteDevTemplate(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['devTemplates'] })
      queryClient.invalidateQueries({ queryKey: ['devTemplate'] })
    },
  })

  const resetSearch = () => setSearch({ title: '', status: '' })

  return (
    <PageShell
      title='模板库'
      description='收藏优秀的 AGENTS.md 等 md 格式文档,支持 Markdown 渲染预览与一键复制'
      actions={
        <Button
          onClick={() => {
            setEditId(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增模板
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='文件名称'
          className='w-48'
          value={search.title}
          onChange={(e) => {
            setSearch((s) => ({ ...s, title: e.target.value }))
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
          <SelectTrigger className='w-28'>
            <SelectValue placeholder='状态' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部状态</SelectItem>
            <SelectItem value='0'>正常</SelectItem>
            <SelectItem value='1'>停用</SelectItem>
          </SelectContent>
        </Select>
        <Button variant='outline' onClick={resetSearch}>
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[900px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-16'>编号</TableHead>
                <TableHead>文件名称</TableHead>
                <TableHead>介绍</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead className='w-16'>排序</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-36 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className='max-w-[220px] truncate font-medium'>
                      {row.title}
                    </TableCell>
                    <TableCell className='max-w-[320px] truncate text-muted-foreground'>
                      {row.intro || '-'}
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
                    <TableCell>{row.sort ?? 0}</TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setDetailId(row.id!)}
                        >
                          <Eye className='size-3.5' />
                          详情
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => {
                            setEditId(row.id!)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className='size-3.5' />
                          编辑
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

      <TemplateDialog
        open={dialogOpen}
        templateId={editId}
        onOpenChange={setDialogOpen}
      />
      <TemplateDetailDialog
        open={detailId != null}
        templateId={detailId}
        onOpenChange={(open) => !open && setDetailId(null)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除开发模板'
        desc={`确定要删除模板「${deleteTarget?.title ?? ''}」吗?`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.id!)
        }
      />
    </PageShell>
  )
}
