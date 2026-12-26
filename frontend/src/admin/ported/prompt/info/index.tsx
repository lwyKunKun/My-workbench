import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { deletePrompt, listPrompt, listPromptCategory } from '@/admin/pw-api/prompt'
import type { PromptInfo } from '@/admin/pw-api/types'
import {
  formatDate,
  promptSourceText,
  promptTypeText,
  statusText,
} from '@/admin/pw-lib/format'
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
import { InfoDetailDialog } from './components/info-detail-dialog'
import { InfoDialog } from './components/info-dialog'

export function PromptManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({
    title: '',
    categoryId: '',
    promptType: '',
    status: '',
  })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PromptInfo | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['prompts', pagination, search],
    queryFn: () =>
      listPrompt({
        ...pagination,
        title: search.title || undefined,
        categoryId: search.categoryId ? Number(search.categoryId) : undefined,
        promptType: search.promptType || undefined,
        status: search.status || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  // 分类下拉数据(全量,量小)
  const { data: categories } = useQuery({
    queryKey: ['promptCategories', { name: '', status: '' }],
    queryFn: () => listPromptCategory(),
    staleTime: 60 * 1000,
  })
  const categoryList = categories ?? []

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deletePrompt(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['prompts'] })
      queryClient.invalidateQueries({ queryKey: ['prompt'] })
    },
  })

  const resetSearch = () =>
    setSearch({ title: '', categoryId: '', promptType: '', status: '' })

  return (
    <PageShell
      title='提示词'
      description='管理提示词库:内容、分类、参考图片与关联链接'
      actions={
        <Button
          onClick={() => {
            setEditId(null)
            setDialogOpen(true)
          }}
        >
          <Plus />
          新增提示词
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='标题'
          className='w-48'
          value={search.title}
          onChange={(e) => {
            setSearch((s) => ({ ...s, title: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.categoryId || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, categoryId: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-40'>
            <SelectValue placeholder='分类' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部分类</SelectItem>
            {categoryList.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={search.promptType || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({ ...s, promptType: v === 'all' ? '' : v }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-28'>
            <SelectValue placeholder='类型' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部类型</SelectItem>
            <SelectItem value='text'>文本</SelectItem>
            <SelectItem value='image'>图像</SelectItem>
            <SelectItem value='video'>视频</SelectItem>
            <SelectItem value='code'>代码</SelectItem>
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
            <SelectItem value='1'>停用</SelectItem>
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
                <TableHead>标题</TableHead>
                <TableHead className='w-24'>分类</TableHead>
                <TableHead className='w-20'>类型</TableHead>
                <TableHead className='w-20'>来源</TableHead>
                <TableHead className='w-20'>公开</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead className='w-20'>使用次数</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className='w-36 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className='max-w-[220px] truncate font-medium'>
                      {row.title}
                    </TableCell>
                    <TableCell>{row.categoryName || '-'}</TableCell>
                    <TableCell>
                      <Badge variant='secondary'>
                        {promptTypeText[row.promptType ?? 'text']}
                      </Badge>
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {promptSourceText[row.source ?? 'original']}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          row.isPublic === '1'
                            ? 'border-border bg-muted text-muted-foreground'
                            : 'text-muted-foreground'
                        }
                      >
                        {row.isPublic === '1' ? '公开' : '私有'}
                      </Badge>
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
                        {statusText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell>{row.usageCount ?? 0}</TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setDetailId(row.id!)}
                        >
                          <Eye className='size-3.5' />
                          详情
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

      <InfoDialog
        open={dialogOpen}
        promptId={editId}
        onOpenChange={setDialogOpen}
      />
      <InfoDetailDialog
        open={detailId != null}
        promptId={detailId}
        onOpenChange={(open) => !open && setDetailId(null)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除提示词'
        desc={`确定要删除提示词「${deleteTarget?.title ?? ''}」吗?其关联图片与链接将一并删除。`}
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
