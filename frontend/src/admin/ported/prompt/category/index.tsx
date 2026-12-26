import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deletePromptCategory, listPromptCategory } from '@/admin/pw-api/prompt'
import type { PromptCategory } from '@/admin/pw-api/types'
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
import { PageShell } from '@/admin/components/layout/page-shell'
import { CategoryDialog } from './components/category-dialog'

export function PromptCategoryManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ name: '', status: '' })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<PromptCategory | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PromptCategory | null>(null)

  // 分类量小,全量拉取,前端不再分页
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['promptCategories', search],
    queryFn: () =>
      listPromptCategory({
        name: search.name || undefined,
        status: search.status || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data ?? []

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deletePromptCategory(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['promptCategories'] })
    },
  })

  return (
    <PageShell
      title='提示词分类'
      description='管理提示词的分类标签,删除分类前需先清空其下提示词'
      actions={
        <Button
          onClick={() => {
            setEditTarget(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增分类
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='分类名称'
          className='w-56'
          value={search.name}
          onChange={(e) => setSearch((s) => ({ ...s, name: e.target.value }))}
        />
        <Select
          value={search.status || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, status: v === 'all' ? '' : v }))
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
          onClick={() => setSearch({ name: '', status: '' })}
        >
          <RotateCcw />
          重置
        </Button>
        {isFetching && (
          <span className='text-xs text-muted-foreground'>刷新中...</span>
        )}
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[720px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-20'>编号</TableHead>
                <TableHead>名称</TableHead>
                <TableHead className='w-24'>图标</TableHead>
                <TableHead>描述</TableHead>
                <TableHead className='w-16'>排序</TableHead>
                <TableHead className='w-20'>状态</TableHead>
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
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className='font-medium'>{row.name}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.icon || '-'}
                    </TableCell>
                    <TableCell className='max-w-[240px] truncate'>
                      {row.description || '-'}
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
      </div>

      <CategoryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        category={editTarget}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除分类'
        desc={`确定要删除分类「${deleteTarget?.name ?? ''}」吗?分类下存在提示词时将无法删除。`}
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
