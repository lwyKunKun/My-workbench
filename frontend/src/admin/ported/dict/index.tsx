import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteDictData,
  deleteDictType,
  listDictData,
  listDictTypeOptions,
} from '@/admin/pw-api/dict'
import type { SysDictData, SysDictType } from '@/admin/pw-api/types'
import { formatDate, statusText } from '@/admin/pw-lib/format'
import { cn } from '@/admin/pw-lib/utils'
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
import { DictDataDialog } from './components/dict-data-dialog'
import { DictTypeDialog } from './components/dict-type-dialog'

/**
 * 字典管理:左侧字典类型(主),右侧选中类型的数据项(从)
 */
export function DictManagement() {
  const queryClient = useQueryClient()

  // ---------- 左侧:字典类型 ----------
  const [typeName, setTypeName] = useState('')
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null)
  const [typeDialogOpen, setTypeDialogOpen] = useState(false)
  const [typeEditTarget, setTypeEditTarget] = useState<SysDictType | null>(null)
  const [typeDeleteTarget, setTypeDeleteTarget] = useState<SysDictType | null>(
    null
  )

  // ---------- 右侧:字典数据 ----------
  const [dataSearch, setDataSearch] = useState({ dictLabel: '', status: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dataDialogOpen, setDataDialogOpen] = useState(false)
  const [dataEditTarget, setDataEditTarget] = useState<SysDictData | null>(null)
  const [dataDeleteTarget, setDataDeleteTarget] = useState<SysDictData | null>(
    null
  )

  const { data: types, isLoading: typesLoading } = useQuery({
    queryKey: ['dictTypes', typeName],
    queryFn: () => listDictTypeOptions({ dictName: typeName || undefined }),
    placeholderData: (prev) => prev,
  })

  const typeList = types ?? []
  // 未手动选择时自动回退到第一个类型(删除选中项后亦然)
  const selectedType =
    typeList.find((t) => t.id === selectedTypeId) ?? typeList[0] ?? null

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['dictData', selectedType?.dictType, pagination, dataSearch],
    queryFn: () =>
      listDictData({
        ...pagination,
        dictType: selectedType!.dictType!,
        dictLabel: dataSearch.dictLabel || undefined,
        status: dataSearch.status || undefined,
      }),
    enabled: !!selectedType?.dictType,
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteTypeMutation = useMutation({
    mutationFn: (id: number) => deleteDictType(id),
    onSuccess: () => {
      toast.success('删除成功')
      setTypeDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['dictTypes'] })
    },
  })

  const deleteDataMutation = useMutation({
    mutationFn: (id: number) => deleteDictData(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDataDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['dictData'] })
    },
  })

  return (
    <PageShell
      title='字典管理'
      description='维护系统字典:左侧选择字典类型,右侧管理其数据项,供各页面下拉复用'
      actions={
        <div className='flex items-center gap-2'>
          <Button
            onClick={() => {
              setTypeEditTarget(null)
              setTypeDialogOpen(true)
            }}
          >
            <Plus />
            新增类型
          </Button>
          <Button
            disabled={!selectedType}
            onClick={() => {
              setDataEditTarget(null)
              setDataDialogOpen(true)
            }}
          >
            <Plus />
            新增数据
          </Button>
        </div>
      }
    >
      <div className='flex flex-1 flex-col gap-4 lg:flex-row'>
        {/* 左侧:字典类型列表 */}
        <aside className='flex w-full shrink-0 flex-col gap-2 lg:w-72'>
          <div className='flex items-center gap-2'>
            <div className='relative flex-1'>
              <Search className='absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                placeholder='搜索字典名称'
                className='pl-8'
                value={typeName}
                onChange={(e) => setTypeName(e.target.value)}
              />
            </div>
          </div>
          <div className='flex-1 overflow-auto rounded-lg border p-1.5'>
            {typesLoading ? (
              <div className='flex h-24 items-center justify-center text-sm text-muted-foreground'>
                <Loader2 className='mr-2 size-4 animate-spin' />
                加载中...
              </div>
            ) : typeList.length === 0 ? (
              <div className='flex h-24 items-center justify-center text-sm text-muted-foreground'>
                暂无字典类型
              </div>
            ) : (
              typeList.map((t) => (
                <div
                  key={t.id}
                  role='button'
                  tabIndex={0}
                  onClick={() => setSelectedTypeId(t.id!)}
                  onKeyDown={(e) =>
                    (e.key === 'Enter' || e.key === ' ') &&
                    setSelectedTypeId(t.id!)
                  }
                  className={cn(
                    'group flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent',
                    selectedType?.id === t.id && 'bg-accent font-medium'
                  )}
                >
                  <BookText className='size-4 shrink-0 text-muted-foreground' />
                  <div className='min-w-0 flex-1'>
                    <p className='truncate'>{t.dictName}</p>
                    <p className='truncate text-xs text-muted-foreground'>
                      {t.dictType}
                    </p>
                  </div>
                  <div className='flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100'>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='size-7'
                      onClick={(e) => {
                        e.stopPropagation()
                        setTypeEditTarget(t)
                        setTypeDialogOpen(true)
                      }}
                    >
                      <Pencil className='size-3.5' />
                      <span className='sr-only'>编辑类型</span>
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='size-7 text-destructive hover:text-destructive'
                      onClick={(e) => {
                        e.stopPropagation()
                        setTypeDeleteTarget(t)
                      }}
                    >
                      <Trash2 className='size-3.5' />
                      <span className='sr-only'>删除类型</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* 右侧:选中类型的字典数据 */}
        <div className='flex min-w-0 flex-1 flex-col gap-2'>
          {!selectedType ? (
            <div className='flex flex-1 items-center justify-center rounded-lg border text-sm text-muted-foreground'>
              请先在左侧选择字典类型
            </div>
          ) : (
            <>
              <div className='flex flex-wrap items-center gap-2'>
                <Input
                  placeholder='数据标签'
                  className='w-44'
                  value={dataSearch.dictLabel}
                  onChange={(e) => {
                    setDataSearch((s) => ({ ...s, dictLabel: e.target.value }))
                    setPagination((p) => ({ ...p, pageNum: 1 }))
                  }}
                />
                <Select
                  value={dataSearch.status || 'all'}
                  onValueChange={(v) => {
                    setDataSearch((s) => ({
                      ...s,
                      status: v === 'all' ? '' : v,
                    }))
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
                    setDataSearch({ dictLabel: '', status: '' })
                    setPagination((p) => ({ ...p, pageNum: 1 }))
                  }}
                >
                  <RotateCcw />
                  重置
                </Button>
                <div className='flex-1' />
                {isFetching && (
                  <span className='text-xs text-muted-foreground'>
                    刷新中...
                  </span>
                )}
              </div>

              <div className='flex-1 overflow-auto rounded-lg border'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className='w-20'>编号</TableHead>
                      <TableHead>数据标签</TableHead>
                      <TableHead>数据值</TableHead>
                      <TableHead className='w-16'>排序</TableHead>
                      <TableHead className='w-20'>状态</TableHead>
                      <TableHead className='w-40'>备注</TableHead>
                      <TableHead>创建时间</TableHead>
                      <TableHead className='w-28 text-right'>操作</TableHead>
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
                          该类型下暂无数据,点击右上角「新增数据」添加
                        </TableCell>
                      </TableRow>
                    ) : (
                      rows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>{row.id}</TableCell>
                          <TableCell className='font-medium'>
                            {row.dictLabel}
                          </TableCell>
                          <TableCell className='font-mono text-muted-foreground'>
                            {row.dictValue}
                          </TableCell>
                          <TableCell>{row.sort ?? 0}</TableCell>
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
                          <TableCell className='max-w-[160px] truncate text-muted-foreground'>
                            {row.remark || '-'}
                          </TableCell>
                          <TableCell>{formatDate(row.createTime)}</TableCell>
                          <TableCell className='text-right'>
                            <div className='flex justify-end gap-1'>
                              <Button
                                variant='ghost'
                                size='sm'
                                className='h-8 px-2 text-xs'
                                onClick={() => {
                                  setDataEditTarget(row)
                                  setDataDialogOpen(true)
                                }}
                              >
                                <Pencil className='size-3.5' />
                                编辑
                              </Button>
                              <Button
                                variant='ghost'
                                size='sm'
                                className='h-8 px-2 text-xs text-destructive hover:text-destructive'
                                onClick={() => setDataDeleteTarget(row)}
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
                onPageChange={(pageNum) =>
                  setPagination((p) => ({ ...p, pageNum }))
                }
                onPageSizeChange={(pageSize) =>
                  setPagination((p) => ({ ...p, pageSize, pageNum: 1 }))
                }
              />
            </>
          )}
        </div>
      </div>

      {/* 类型对话框 */}
      <DictTypeDialog
        open={typeDialogOpen}
        onOpenChange={(open) => {
          setTypeDialogOpen(open)
          if (!open) setTypeEditTarget(null)
        }}
        dictType={typeEditTarget}
      />
      <ConfirmDialog
        open={!!typeDeleteTarget}
        onOpenChange={(open) => !open && setTypeDeleteTarget(null)}
        title='删除字典类型'
        desc={`确定要删除字典类型「${typeDeleteTarget?.dictName ?? ''}」吗?其下所有字典数据将一并删除。`}
        confirmText='删除'
        destructive
        isLoading={deleteTypeMutation.isPending}
        handleConfirm={() =>
          typeDeleteTarget && deleteTypeMutation.mutate(typeDeleteTarget.id!)
        }
      />

      {/* 数据对话框 */}
      <DictDataDialog
        open={dataDialogOpen}
        onOpenChange={(open) => {
          setDataDialogOpen(open)
          if (!open) setDataEditTarget(null)
        }}
        dictType={selectedType?.dictType ?? ''}
        dictTypeName={selectedType?.dictName ?? ''}
        data={dataEditTarget}
      />
      <ConfirmDialog
        open={!!dataDeleteTarget}
        onOpenChange={(open) => !open && setDataDeleteTarget(null)}
        title='删除字典数据'
        desc={`确定要删除数据「${dataDeleteTarget?.dictLabel ?? ''}」吗?`}
        confirmText='删除'
        destructive
        isLoading={deleteDataMutation.isPending}
        handleConfirm={() =>
          dataDeleteTarget && deleteDataMutation.mutate(dataDeleteTarget.id!)
        }
      />
    </PageShell>
  )
}
