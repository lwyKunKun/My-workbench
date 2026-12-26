import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import {
  Eye,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteDevResource, listDevResource } from '@/admin/pw-api/dev-resource'
import { listEnabledDictData } from '@/admin/pw-api/dict'
import type { DevResource } from '@/admin/pw-api/types'
import { devResourceStatusText, formatDate } from '@/admin/pw-lib/format'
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
import { ResourceDialog } from './components/resource-dialog'

/** 类型字典标识(字典管理维护的 Skill/Plugin/MCP 分类) */
const DICT_TYPE = 'ai_tool'

export function DevResourceManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({
    name: '',
    resourceType: '',
    status: '',
  })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DevResource | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['devResources', pagination, search],
    queryFn: () =>
      listDevResource({
        ...pagination,
        name: search.name || undefined,
        resourceType: search.resourceType || undefined,
        status: search.status || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  // 类型字典(全量启用项,量小)
  const { data: dictData } = useQuery({
    queryKey: ['dictData', DICT_TYPE],
    queryFn: () => listEnabledDictData(DICT_TYPE),
    staleTime: 60 * 1000,
  })
  const typeList = dictData ?? []
  const typeLabelMap = Object.fromEntries(
    typeList.map((d) => [d.dictValue ?? '', d.dictLabel ?? d.dictValue ?? ''])
  )

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteDevResource(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['devResources'] })
    },
  })

  const resetSearch = () =>
    setSearch({ name: '', resourceType: '', status: '' })

  return (
    <PageShell
      title='工具收藏'
      description='管理收集的 Skill、Plugin、MCP 服务器等 AI 工具资源'
      actions={
        <Button
          onClick={() => {
            setEditId(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增资源
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='名称'
          className='w-48'
          value={search.name}
          onChange={(e) => {
            setSearch((s) => ({ ...s, name: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.resourceType || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, resourceType: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-40'>
            <SelectValue placeholder='类型' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部类型</SelectItem>
            {typeList.map((d) => (
              <SelectItem key={d.id} value={d.dictValue ?? ''}>
                {d.dictLabel}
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
          <SelectTrigger className='w-28'>
            <SelectValue placeholder='状态' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部状态</SelectItem>
            <SelectItem value='0'>正常</SelectItem>
            <SelectItem value='1'>过时</SelectItem>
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
                <TableHead>名称</TableHead>
                <TableHead className='w-24'>类型</TableHead>
                <TableHead>介绍</TableHead>
                <TableHead>地址</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-36 text-right'>操作</TableHead>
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
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className='max-w-[180px] truncate font-medium'>
                      {row.name}
                    </TableCell>
                    <TableCell>
                      <Badge variant='secondary'>
                        {typeLabelMap[row.resourceType ?? ''] ??
                          row.resourceType ??
                          '-'}
                      </Badge>
                    </TableCell>
                    <TableCell className='max-w-[260px] truncate text-muted-foreground'>
                      {row.intro || '-'}
                    </TableCell>
                    <TableCell className='max-w-[260px]'>
                      <a
                        href={row.address}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='flex max-w-[260px] items-center gap-1 truncate text-primary hover:underline'
                        title={row.address}
                      >
                        <span className='truncate'>{row.address}</span>
                        <ExternalLink className='size-3.5 shrink-0 text-muted-foreground' />
                      </a>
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
                        {devResourceStatusText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          asChild
                        >
                          <Link
                            to='/dev/resource/$id'
                            params={{ id: String(row.id) }}
                          >
                            <Eye className='size-3.5' />
                            详情
                          </Link>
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

      <ResourceDialog
        open={dialogOpen}
        resourceId={editId}
        onOpenChange={setDialogOpen}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除工具收藏'
        desc={`确定要删除资源「${deleteTarget?.name ?? ''}」吗?`}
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
