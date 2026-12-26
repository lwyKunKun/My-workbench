import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearch } from '@/admin/compat/router'
import { RotateCcw, Trash2, View } from 'lucide-react'
import { toast } from 'sonner'
import { cleanJobLog, deleteJobLog, listJobLog } from '@/admin/pw-api/job'
import type { SysJobLog } from '@/admin/pw-api/types'
import { formatDate, successFailText } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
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

export function JobLogManagement() {
  const searchParam = useSearch({ strict: false }) as { jobName?: string }
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({
    jobName: (searchParam as { jobName?: string })?.jobName ?? '',
    status: '',
  })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [detailTarget, setDetailTarget] = useState<SysJobLog | null>(null)
  const [cleanOpen, setCleanOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['jobLogs', pagination, search],
    queryFn: () => listJobLog({ ...pagination, ...search }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 翻页/筛选后清空选择，避免跨页误删看不见的行
  useEffect(() => {
    setSelectedIds([])
  }, [pagination.pageNum, pagination.pageSize, search])

  const deleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteJobLog(ids),
    onSuccess: () => {
      toast.success('删除成功')
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['jobLogs'] })
    },
  })

  const cleanMutation = useMutation({
    mutationFn: cleanJobLog,
    onSuccess: () => {
      toast.success('已清空任务日志')
      setCleanOpen(false)
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['jobLogs'] })
    },
  })

  return (
    <PageShell
      title='任务日志'
      description='定时任务执行记录与异常信息'
      actions={
        <div className='flex items-center gap-2'>
          {selectedIds.length > 0 && (
            <Button
              variant='destructive'
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 />
              批量删除 ({selectedIds.length})
            </Button>
          )}
          <Button variant='outline' onClick={() => setCleanOpen(true)}>
            <Trash2 />
            清空日志
          </Button>
        </div>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='任务名称'
          className='w-48'
          value={search.jobName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, jobName: e.target.value }))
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
            <SelectItem value='0'>成功</SelectItem>
            <SelectItem value='1'>失败</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() => setSearch({ jobName: '', status: '' })}
        >
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[920px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-10'>
                  <Checkbox
                    checked={
                      rows.length > 0 && selectedIds.length === rows.length
                    }
                    onCheckedChange={(checked) =>
                      setSelectedIds(checked ? rows.map((r) => r.jobLogId) : [])
                    }
                    aria-label='全选'
                  />
                </TableHead>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>任务名称</TableHead>
                <TableHead className='w-20'>分组</TableHead>
                <TableHead>调度目标</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>开始时间</TableHead>
                <TableHead>结束时间</TableHead>
                <TableHead className='w-20 text-right'>操作</TableHead>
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
                  <TableRow key={row.jobLogId}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(row.jobLogId)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked
                              ? [...prev, row.jobLogId]
                              : prev.filter((v) => v !== row.jobLogId)
                          )
                        }
                        aria-label={`选择 ${row.jobLogId}`}
                      />
                    </TableCell>
                    <TableCell>{row.jobLogId}</TableCell>
                    <TableCell className='font-medium'>{row.jobName}</TableCell>
                    <TableCell>
                      {row.jobGroup === 'SYSTEM' ? '系统' : '默认'}
                    </TableCell>
                    <TableCell className='max-w-56 truncate font-mono text-xs'>
                      {row.invokeTarget}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          row.status === '0'
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'text-destructive'
                        }
                      >
                        {successFailText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(row.startTime)}</TableCell>
                    <TableCell>{formatDate(row.stopTime)}</TableCell>
                    <TableCell className='text-right'>
                      <Button
                        variant='ghost'
                        size='sm'
                        className='h-8 px-2 text-xs'
                        onClick={() => setDetailTarget(row)}
                      >
                        <View className='size-3.5' />
                        详情
                      </Button>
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

      <Dialog
        open={!!detailTarget}
        onOpenChange={(open) => !open && setDetailTarget(null)}
      >
        <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>任务执行详情</DialogTitle>
            <DialogDescription>
              {detailTarget?.jobName} ·{' '}
              {detailTarget && successFailText[detailTarget.status ?? '0']}
            </DialogDescription>
          </DialogHeader>
          {detailTarget && (
            <div className='space-y-3 text-sm'>
              <div className='grid grid-cols-[6rem_1fr] gap-2'>
                <span className='font-medium text-muted-foreground'>
                  调度目标
                </span>
                <span className='font-mono text-xs break-all'>
                  {detailTarget.invokeTarget}
                </span>
              </div>
              <div className='grid grid-cols-[6rem_1fr] gap-2'>
                <span className='font-medium text-muted-foreground'>
                  执行信息
                </span>
                <span className='break-all'>
                  {detailTarget.jobMessage || '-'}
                </span>
              </div>
              <div className='grid grid-cols-[6rem_1fr] gap-2'>
                <span className='font-medium text-muted-foreground'>
                  异常信息
                </span>
                <pre className='rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
                  {detailTarget.exceptionInfo || '-'}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title='清空任务日志'
        desc='将删除全部任务日志记录,该操作不可恢复。确定继续吗?'
        confirmText='清空'
        destructive
        isLoading={cleanMutation.isPending}
        handleConfirm={() => cleanMutation.mutate()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title='批量删除'
        desc={`将删除选中的 ${selectedIds.length} 条任务日志记录,该操作不可恢复。确定继续吗?`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (selectedIds.length > 0) deleteMutation.mutate(selectedIds)
          else setDeleteOpen(false)
        }}
      />
    </PageShell>
  )
}
