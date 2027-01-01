import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { NoticeDialog } from './components/notice-dialog'

export function NoticeManagement() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState({ noticeTitle: '', noticeType: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SysNotice | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SysNotice | null>(null)
  const [detailTarget, setDetailTarget] = useState<SysNotice | null>(null)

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

  // 站内信点击跳转：?title=xxx&open=1 → 按标题定位并自动打开详情弹窗
  const urlTitle = searchParams.get('title')
  const urlOpen = searchParams.get('open') === '1'
  const autoOpenDone = useRef(false)
  useEffect(() => {
    if (urlTitle) {
      setSearch({ noticeTitle: urlTitle, noticeType: '' })
      setPagination((p) => ({ ...p, pageNum: 1 }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!urlOpen || autoOpenDone.current || isLoading) return
    const target = urlTitle
      ? rows.find((r) => r.noticeTitle === urlTitle)
      : rows[0]
    if (target) {
      autoOpenDone.current = true
      setDetailTarget(target)
      setSearchParams({}, { replace: true })
    }
  }, [rows, isLoading, urlOpen, urlTitle, setSearchParams])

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
                <TableHead className='w-40 text-center'>操作</TableHead>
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
                      <button
                        type='button'
                        onClick={() => setDetailTarget(row)}
                        className='max-w-72 truncate text-left hover:text-primary hover:underline'
                        title={`查看详情：${row.noticeTitle}`}
                      >
                        {row.noticeTitle}
                      </button>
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
                    <TableCell className='text-center'>
                      <div className='inline-flex items-center justify-center gap-0.5'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setDetailTarget(row)}
                        >
                          <Eye className='size-3.5' />
                          详情
                        </Button>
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

      {/* 公告详情 */}
      <Dialog
        open={!!detailTarget}
        onOpenChange={(o) => !o && setDetailTarget(null)}
      >
        <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-xl'>
          {detailTarget && (
            <>
              <DialogHeader>
                <div className='flex items-start gap-2 pt-1'>
                  <Badge
                    variant={
                      detailTarget.noticeType === '2' ? 'default' : 'secondary'
                    }
                    className='mt-0.5 shrink-0'
                  >
                    {noticeTypeText[detailTarget.noticeType ?? '1']}
                  </Badge>
                  <DialogTitle className='text-left text-[15px] font-semibold leading-snug'>
                    {detailTarget.noticeTitle}
                  </DialogTitle>
                </div>
                <DialogDescription className='sr-only'>
                  通知公告详情
                </DialogDescription>
              </DialogHeader>

              <div className='space-y-4'>
                <div className='flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground'>
                  <span>
                    状态：
                    <span
                      className={
                        detailTarget.status === '0'
                          ? 'font-medium text-emerald-600 dark:text-emerald-400'
                          : ''
                      }
                    >
                      {detailTarget.status === '1'
                        ? '关闭'
                        : statusText[detailTarget.status ?? '0']}
                    </span>
                  </span>
                  <span>创建者：{detailTarget.createBy || '-'}</span>
                  <span>创建时间：{formatDate(detailTarget.createTime)}</span>
                </div>

                <div className='rounded-lg border bg-muted/20 p-4'>
                  <p className='mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/80'>
                    内容
                  </p>
                  {detailTarget.noticeContent ? (
                    <p className='whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90'>
                      {detailTarget.noticeContent}
                    </p>
                  ) : (
                    <p className='text-xs text-muted-foreground'>（无内容）</p>
                  )}
                </div>

                {detailTarget.remark && (
                  <div className='text-xs text-muted-foreground'>
                    <span className='font-medium'>备注：</span>
                    {detailTarget.remark}
                  </div>
                )}
              </div>

              <DialogFooter className='gap-2 sm:justify-end'>
                <Button variant='outline' onClick={() => setDetailTarget(null)}>
                  关闭
                </Button>
                <Button
                  onClick={() => {
                    const target = detailTarget
                    setDetailTarget(null)
                    setEditTarget(target)
                    setDialogOpen(true)
                  }}
                >
                  <Pencil /> 编辑
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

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
