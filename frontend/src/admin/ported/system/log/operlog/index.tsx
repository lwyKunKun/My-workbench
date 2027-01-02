import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Trash2, View } from 'lucide-react'
import { toast } from 'sonner'
import { cleanOperlog, deleteOperlog, listOperlog } from '@/admin/pw-api/log'
import type { SysOperLog } from '@/admin/pw-api/types'
import { businessTypeText, formatDate, successFailText } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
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
import { OperLogDetailDialog } from './components/operlog-detail-dialog'

const BUSINESS_TYPES = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'EXPORT',
  'IMPORT',
  'FORCE',
  'GENCODE',
  'CLEAN',
  'OTHER',
] as const

export function OperLogManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({
    title: '',
    operName: '',
    businessType: '',
    status: '',
  })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [detailTarget, setDetailTarget] = useState<SysOperLog | null>(null)
  const [cleanOpen, setCleanOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['operlog', pagination, search],
    queryFn: () => listOperlog({ ...pagination, ...search }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 翻页/筛选后清空选择，避免跨页误删看不见的行
  useEffect(() => {
    setSelectedIds([])
  }, [pagination.pageNum, pagination.pageSize, search])

  const deleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteOperlog(ids),
    onSuccess: () => {
      toast.success('删除成功')
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['operlog'] })
    },
  })

  const cleanMutation = useMutation({
    mutationFn: cleanOperlog,
    onSuccess: () => {
      toast.success('已清空操作日志')
      setCleanOpen(false)
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['operlog'] })
    },
  })

  return (
    <PageShell
      title='操作日志'
      description='系统操作行为记录(带请求参数与返回结果)'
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
          placeholder='操作模块'
          className='w-40'
          value={search.title}
          onChange={(e) => {
            setSearch((s) => ({ ...s, title: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Input
          placeholder='操作人员'
          className='w-40'
          value={search.operName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, operName: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.businessType || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, businessType: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-32'>
            <SelectValue placeholder='操作类型' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部类型</SelectItem>
            {BUSINESS_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {businessTypeText[t]}
              </SelectItem>
            ))}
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
            <SelectItem value='1'>异常</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() =>
            setSearch({ title: '', operName: '', businessType: '', status: '' })
          }
        >
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[980px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-10'>
                  <Checkbox
                    checked={
                      rows.length > 0 && selectedIds.length === rows.length
                    }
                    onCheckedChange={(checked) =>
                      setSelectedIds(checked ? rows.map((r) => r.operId) : [])
                    }
                    aria-label='全选'
                  />
                </TableHead>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>模块</TableHead>
                <TableHead className='w-20'>类型</TableHead>
                <TableHead>方法</TableHead>
                <TableHead>操作人</TableHead>
                <TableHead>IP</TableHead>
                <TableHead className='w-20'>耗时</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>操作时间</TableHead>
                <TableHead className='w-20 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={11} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.operId}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(row.operId)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked
                              ? [...prev, row.operId]
                              : prev.filter((v) => v !== row.operId)
                          )
                        }
                        aria-label={`选择 ${row.operId}`}
                      />
                    </TableCell>
                    <TableCell>{row.operId}</TableCell>
                    <TableCell className='font-medium'>{row.title}</TableCell>
                    <TableCell>
                      <Badge variant='secondary'>
                        {businessTypeText[row.businessType ?? 'OTHER'] ??
                          row.businessType}
                      </Badge>
                    </TableCell>
                    <TableCell className='max-w-64 truncate font-mono text-xs text-muted-foreground'>
                      {row.method}
                    </TableCell>
                    <TableCell>{row.operName}</TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.operIp}
                    </TableCell>
                    <TableCell>
                      {row.costTime !== undefined ? `${row.costTime}ms` : '-'}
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
                    <TableCell>{formatDate(row.operTime)}</TableCell>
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

      <OperLogDetailDialog
        open={!!detailTarget}
        onOpenChange={(open) => !open && setDetailTarget(null)}
        log={detailTarget}
      />
      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title='清空操作日志'
        desc='将删除全部操作日志记录,该操作不可恢复。确定继续吗?'
        confirmText='清空'
        destructive
        isLoading={cleanMutation.isPending}
        handleConfirm={() => cleanMutation.mutate()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title='批量删除'
        desc={`将删除选中的 ${selectedIds.length} 条操作日志记录,该操作不可恢复。确定继续吗?`}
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
