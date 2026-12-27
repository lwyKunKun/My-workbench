import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ellipsis,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  changeUserStatus,
  deleteUser,
  listUser,
} from '@/admin/pw-api/user'
import type { UserVo } from '@/admin/pw-api/types'
import { formatDate, sexText, statusText } from '@/admin/pw-lib/format'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import { Switch } from '@/admin/components/ui/switch'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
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
import { UserDialog } from './components/user-dialog'
import { ResetPwdDialog } from './components/reset-pwd-dialog'

type DialogState =
  | { type: null }
  | { type: 'add' }
  | { type: 'edit'; user: UserVo }
  | { type: 'resetPwd'; user: UserVo }
  | { type: 'delete'; users: UserVo[] }

export function UserManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({
    userName: '',
    phonenumber: '',
    status: '',
  })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialog, setDialog] = useState<DialogState>({ type: null })
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['users', pagination, search],
    queryFn: () => listUser({ ...pagination, ...search }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 翻页/筛选后清空选择，避免批量删除数量与可见行不符或跨页误删
  useEffect(() => {
    setSelectedIds([])
  }, [pagination.pageNum, pagination.pageSize, search])

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: number; status: '0' | '1' }) =>
      changeUserStatus(userId, status),
    onSuccess: () => {
      toast.success('状态修改成功')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteUser(ids),
    onSuccess: () => {
      toast.success('删除成功')
      setSelectedIds([])
      setDialog({ type: null })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const toggleSelect = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((v) => v !== id)
    )
  }

  const resetSearch = () => {
    setSearch({ userName: '', phonenumber: '', status: '' })
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  const handleSearch = () => {
    setPagination((p) => ({ ...p, pageNum: 1 }))
    // 触发重新查询:search 是 state,直接改即可
    setSearch((s) => ({ ...s }))
  }

  return (
    <PageShell
      title='用户管理'
      description='管理系统的登录用户'
      actions={
        <div className='flex items-center gap-2'>
          {selectedIds.length > 0 && (
            <Button
              variant='destructive'
              onClick={() => {
                const targets = rows.filter((r) => selectedIds.includes(r.userId))
                setDialog({ type: 'delete', users: targets })
              }}
            >
              <Trash2 />
              批量删除 ({selectedIds.length})
            </Button>
          )}
          <Button onClick={() => setDialog({ type: 'add' })}>
            <Plus />
            新增用户
          </Button>
        </div>
      }
    >
      {/* 搜索栏 */}
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='用户名称'
          className='w-48'
          value={search.userName}
          onChange={(e) => setSearch((s) => ({ ...s, userName: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Input
          placeholder='手机号码'
          className='w-48'
          value={search.phonenumber}
          onChange={(e) => setSearch((s) => ({ ...s, phonenumber: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Select
          value={search.status || 'all'}
          onValueChange={(v) => setSearch((s) => ({ ...s, status: v === 'all' ? '' : v }))}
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
        <Button onClick={handleSearch}>
          <Search />
          搜索
        </Button>
        <Button variant='outline' onClick={resetSearch}>
          <RotateCcw />
          重置
        </Button>
      </div>

      {/* 表格 */}
      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[900px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-10'>
                  <Checkbox
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onCheckedChange={(checked) =>
                      setSelectedIds(
                        checked ? rows.map((r) => r.userId) : []
                      )
                    }
                    aria-label='全选'
                  />
                </TableHead>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>用户名称</TableHead>
                <TableHead>昵称</TableHead>
                <TableHead>手机号</TableHead>
                <TableHead>性别</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-24 text-right'>操作</TableHead>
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
                  <TableRow key={row.userId}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(row.userId)}
                        onCheckedChange={(checked) =>
                          toggleSelect(row.userId, !!checked)
                        }
                        aria-label={`选择 ${row.userName}`}
                      />
                    </TableCell>
                    <TableCell>{row.userId}</TableCell>
                    <TableCell className='font-medium'>{row.userName}</TableCell>
                    <TableCell>{row.nickName}</TableCell>
                    <TableCell>{row.phonenumber || '-'}</TableCell>
                    <TableCell>{sexText[row.sex ?? '2'] ?? '-'}</TableCell>
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <Switch
                          checked={row.status === '0'}
                          disabled={
                            statusMutation.isPending &&
                            statusMutation.variables?.userId === row.userId
                          }
                          onCheckedChange={(checked) =>
                            statusMutation.mutate({
                              userId: row.userId,
                              status: checked ? '0' : '1',
                            })
                          }
                          aria-label={`启停 ${row.userName}`}
                        />
                        <span className='text-xs text-muted-foreground'>
                          {statusText[row.status ?? '0']}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant='ghost' size='icon' className='size-8'>
                            <Ellipsis className='size-4' />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align='end'>
                          <DropdownMenuItem
                            onClick={() => setDialog({ type: 'edit', user: row })}
                          >
                            <Pencil />
                            编辑
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setDialog({ type: 'resetPwd', user: row })}
                          >
                            <KeyRound />
                            重置密码
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant='destructive'
                            onClick={() =>
                              setDialog({ type: 'delete', users: [row] })
                            }
                          >
                            <Trash2 />
                            删除
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
          onPageChange={(pageNum) => setPagination((p) => ({ ...p, pageNum }))}
          onPageSizeChange={(pageSize) =>
            setPagination({ pageNum: 1, pageSize })
          }
        />
      </div>

      {/* 对话框 */}
      <UserDialog
        open={dialog.type === 'add' || dialog.type === 'edit'}
        onOpenChange={(open) => !open && setDialog({ type: null })}
        user={dialog.type === 'edit' ? dialog.user : null}
      />
      <ResetPwdDialog
        open={dialog.type === 'resetPwd'}
        onOpenChange={(open) => !open && setDialog({ type: null })}
        user={dialog.type === 'resetPwd' ? dialog.user : null}
      />
      <ConfirmDialog
        open={dialog.type === 'delete'}
        onOpenChange={(open) => !open && setDialog({ type: null })}
        title='删除用户'
        desc={`确定要删除 ${
          dialog.type === 'delete'
            ? dialog.users.map((u) => u.userName).join('、')
            : ''
        } 吗?该操作不可恢复。`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (dialog.type === 'delete') {
            deleteMutation.mutate(dialog.users.map((u) => u.userId))
          }
        }}
      />
    </PageShell>
  )
}
