import { useState } from 'react'
import { useNavigate } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardList,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  changeJobStatus,
  deleteJob,
  listJob,
  runJob,
} from '@/admin/pw-api/job'
import type { SysJob } from '@/admin/pw-api/types'
import { statusText } from '@/admin/pw-lib/format'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Switch } from '@/admin/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import { JobDialog } from './components/job-dialog'

const misfireText: Record<string, string> = {
  '1': '立即执行',
  '2': '执行一次',
  '3': '放弃执行',
}

export function JobManagement() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ jobName: '', jobGroup: '', status: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<SysJob | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SysJob | null>(null)
  const [runTarget, setRunTarget] = useState<SysJob | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['jobs', pagination, search],
    queryFn: () => listJob({ ...pagination, ...search }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const statusMutation = useMutation({
    mutationFn: ({ jobId, status }: { jobId: number; status: '0' | '1' }) =>
      changeJobStatus(jobId, status),
    onSuccess: (_, vars) => {
      toast.success(vars.status === '1' ? '任务已暂停' : '任务已恢复')
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
    },
  })

  const runMutation = useMutation({
    mutationFn: (jobId: number) => runJob(jobId),
    onSuccess: () => {
      toast.success('已触发一次执行,结果可在任务日志中查看')
      setRunTarget(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (jobId: number) => deleteJob(jobId),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
    },
  })

  return (
    <PageShell
      title='定时任务'
      description='Quartz 集群化定时任务的调度管理'
      actions={
        <Button
          onClick={() => {
            setEditTarget(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增任务
        </Button>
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
          value={search.jobGroup || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, jobGroup: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-32'>
            <SelectValue placeholder='分组' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部分组</SelectItem>
            <SelectItem value='DEFAULT'>默认</SelectItem>
            <SelectItem value='SYSTEM'>系统</SelectItem>
          </SelectContent>
        </Select>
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
            <SelectItem value='1'>暂停</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() => setSearch({ jobName: '', jobGroup: '', status: '' })}
        >
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[1000px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-16'>编号</TableHead>
                <TableHead>任务名称</TableHead>
                <TableHead className='w-20'>分组</TableHead>
                <TableHead>调度目标</TableHead>
                <TableHead>Cron</TableHead>
                <TableHead className='w-24'>错过策略</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead className='w-52 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.jobId}>
                    <TableCell>{row.jobId}</TableCell>
                    <TableCell className='font-medium'>{row.jobName}</TableCell>
                    <TableCell>
                      {row.jobGroup === 'SYSTEM' ? '系统' : '默认'}
                    </TableCell>
                    <TableCell className='max-w-56 truncate font-mono text-xs'>
                      {row.invokeTarget}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.cronExpression}
                    </TableCell>
                    <TableCell className='text-xs'>
                      {misfireText[row.misfirePolicy ?? '3']}
                    </TableCell>
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <Switch
                          checked={row.status === '0'}
                          disabled={
                            statusMutation.isPending &&
                            statusMutation.variables?.jobId === row.jobId
                          }
                          onCheckedChange={(checked) =>
                            statusMutation.mutate({
                              jobId: row.jobId!,
                              status: checked ? '0' : '1',
                            })
                          }
                          aria-label={`启停 ${row.jobName}`}
                        />
                        <span className='text-xs text-muted-foreground'>
                          {row.status === '0' ? statusText['0'] : '暂停'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setRunTarget(row)}
                        >
                          <Play className='size-3.5' />
                          执行
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() =>
                            navigate({
                              to: '/monitor/jobLog',
                              search: { jobName: row.jobName ?? '' },
                            })
                          }
                        >
                          <ClipboardList className='size-3.5' />
                          日志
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
                          className='h-8 px-2 text-destructive text-xs hover:text-destructive'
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
            onPageChange={(pageNum) => setPagination((p) => ({ ...p, pageNum }))}
            onPageSizeChange={(pageSize) => setPagination({ pageNum: 1, pageSize })}
          />
        </div>
      </div>

      <JobDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        job={editTarget}
      />
      <ConfirmDialog
        open={!!runTarget}
        onOpenChange={(open) => !open && setRunTarget(null)}
        title='立即执行任务'
        desc={`确定立即执行一次「${runTarget?.jobName ?? ''}」吗?执行结果请到任务日志查看。`}
        confirmText='执行'
        isLoading={runMutation.isPending}
        handleConfirm={() => runTarget && runMutation.mutate(runTarget.jobId!)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除任务'
        desc={`确定要删除任务「${deleteTarget?.jobName ?? ''}」吗?`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.jobId!)
        }
      />
    </PageShell>
  )
}
