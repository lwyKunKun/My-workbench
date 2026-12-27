import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deleteNotice, listNotice } from '@/admin/pw-api/notice'
import type { SysNotice } from '@/admin/pw-api/types'
import { formatDate, noticeTypeText, statusText } from '@/admin/pw-lib/format'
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
import { NoticeDialog } from './components/notice-dialog'

export function NoticeManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ noticeTitle: '', noticeType: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SysNotice | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SysNotice | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['notices', pagination, search],
    queryFn: () =>
      listNotice({
        ...pagination,
        noticeTitle: search.noticeTitle || undefined,
        noticeType: (search.noticeType || undefined) as '1' | '2' | undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteNotice(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['notices'] })
    },
  })

  return (
    <PageShell
      title='通知公告'
      description='发布通知与公告,保存后实时推送给在线用户'
      actions={
        <Button
          onClick={() => {
            setEditTarget(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增公告
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='公告标题'
          className='w-56'
          value={search.noticeTitle}
          onChange={(e) => {
            setSearch((s) => ({ ...s, noticeTitle: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.noticeType || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, noticeType: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-32'>
            <SelectValue placeholder='类型' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部类型</SelectItem>
            <SelectItem value='1'>通知</SelectItem>
            <SelectItem value='2'>公告</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() => setSearch({ noticeTitle: '', noticeType: '' })}
        >
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[800px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>标题</TableHead>
                <TableHead className='w-20'>类型</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>创建者</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-28 text-right'>操作</TableHead>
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
                  <TableRow key={row.noticeId}>
                    <TableCell>{row.noticeId}</TableCell>
                    <TableCell className='font-medium'>
                      {row.noticeTitle}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.noticeType === '2' ? 'default' : 'secondary'
                        }
                      >
                        {noticeTypeText[row.noticeType ?? '1']}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          row.status === '0'
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'text-muted-foreground'
                        }
                      >
                        {row.status === '1'
                          ? '关闭'
                          : statusText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell>{row.createBy || '-'}</TableCell>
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
        </div>
        <ServerPagination
          total={total}
          pageNum={pagination.pageNum}
          pageSize={pagination.pageSize}
          disabled={isFetching}
          className='mt-3'
          onPageChange={(pageNum) =>
            setPagination((p) => ({ ...p, pageNum }))
          }
          onPageSizeChange={(pageSize) =>
            setPagination({ pageNum: 1, pageSize })
          }
        />
      </div>

      <NoticeDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        notice={editTarget}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除公告'
        desc={`确定要删除公告「${deleteTarget?.noticeTitle ?? ''}」吗?`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.noticeId!)
        }
      />
    </PageShell>
  )
}
