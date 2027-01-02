import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cleanLogininfor, deleteLogininfor, listLogininfor } from '@/admin/pw-api/log'
import type { SysLogininfor } from '@/admin/pw-api/types'
import { formatDate, successFailText } from '@/admin/pw-lib/format'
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

export function LogininforManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ userName: '', ipaddr: '', status: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [cleanOpen, setCleanOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['logininfor', pagination, search],
    queryFn: () => listLogininfor({ ...pagination, ...search }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 翻页/筛选后清空选择，避免跨页误删看不见的行
  useEffect(() => {
    setSelectedIds([])
  }, [pagination.pageNum, pagination.pageSize, search])

  const deleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteLogininfor(ids),
    onSuccess: () => {
      toast.success('删除成功')
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['logininfor'] })
    },
  })

  const cleanMutation = useMutation({
    mutationFn: cleanLogininfor,
    onSuccess: () => {
      toast.success('已清空登录日志')
      setCleanOpen(false)
      setSelectedIds([])
      queryClient.invalidateQueries({ queryKey: ['logininfor'] })
    },
  })

  return (
    <PageShell
      title='登录日志'
      description='系统登录记录(成功/失败)'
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
          placeholder='登录账号'
          className='w-44'
          value={search.userName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, userName: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Input
          placeholder='登录 IP'
          className='w-44'
          value={search.ipaddr}
          onChange={(e) => {
            setSearch((s) => ({ ...s, ipaddr: e.target.value }))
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
          onClick={() => setSearch({ userName: '', ipaddr: '', status: '' })}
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
                      setSelectedIds(checked ? rows.map((r) => r.infoId) : [])
                    }
                    aria-label='全选'
                  />
                </TableHead>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>账号</TableHead>
                <TableHead>IP 地址</TableHead>
                <TableHead>浏览器</TableHead>
                <TableHead>操作系统</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>描述</TableHead>
                <TableHead>登录时间</TableHead>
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
                rows.map((row: SysLogininfor) => (
                  <TableRow key={row.infoId}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(row.infoId)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked
                              ? [...prev, row.infoId]
                              : prev.filter((v) => v !== row.infoId)
                          )
                        }
                        aria-label={`选择 ${row.infoId}`}
                      />
                    </TableCell>
                    <TableCell>{row.infoId}</TableCell>
                    <TableCell className='font-medium'>
                      {row.userName}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.ipaddr}
                    </TableCell>
                    <TableCell>{row.browser || '-'}</TableCell>
                    <TableCell>{row.os || '-'}</TableCell>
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
                    <TableCell>{row.msg}</TableCell>
                    <TableCell>{formatDate(row.loginTime)}</TableCell>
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

      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title='清空登录日志'
        desc='将删除全部登录日志记录,该操作不可恢复。确定继续吗?'
        confirmText='清空'
        destructive
        isLoading={cleanMutation.isPending}
        handleConfirm={() => cleanMutation.mutate()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title='批量删除'
        desc={`将删除选中的 ${selectedIds.length} 条登录日志记录,该操作不可恢复。确定继续吗?`}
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
