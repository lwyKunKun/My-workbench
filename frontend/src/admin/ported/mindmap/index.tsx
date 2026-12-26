import { useEffect, useState } from 'react'
import { useNavigate } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteMindMaps, listMindMaps, resyncMindMap } from '@/admin/pw-api/mindmap'
import type { MindMap } from '@/admin/pw-api/types'
import { formatMindMapTime } from '@/admin/ported/mindmap/lib'
import { ragStatusMeta } from '@/admin/pw-lib/rag-status'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'

export function MindMapManagement() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [deleteTarget, setDeleteTarget] = useState<MindMap | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['mindmaps', pagination, keyword],
    queryFn: () =>
      listMindMaps({ ...pagination, keyword: keyword || undefined }),
    placeholderData: (prev) => prev,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      const syncing = rows.some(
        (row) =>
          row.syncRag === '1' &&
          (row.ragStatus === 'pending' || row.ragStatus === 'processing')
      )
      return syncing ? 3000 : false
    },
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['mindmaps'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteMindMaps(id),
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidate()
    },
  })

  const resyncMutation = useMutation({
    mutationFn: (id: number) => resyncMindMap(id),
    onSuccess: () => {
      toast.success('已重新提交入库同步')
      invalidate()
    },
  })

  const openEditor = (id?: number) => {
    void navigate({
      to: '/mindmap/editor',
      search: id == null ? {} : { id },
    })
  }

  const handleSearch = () => {
    setKeyword(keywordInput.trim())
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  const resetSearch = () => {
    setKeywordInput('')
    setKeyword('')
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='思维导图管理'
      description='创建、编辑思维导图，并按单条粒度同步到知识库 RAG 索引'
      actions={
        <Button onClick={() => openEditor()}>
          <Plus />
          新建思维导图
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='标题或摘要'
          className='w-56'
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Button onClick={handleSearch}>
          <Search />
          搜索
        </Button>
        <Button variant='outline' onClick={resetSearch}>
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='rounded-xl border border-border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>标题</TableHead>
              <TableHead className='w-56'>标签</TableHead>
              <TableHead className='w-24'>节点数</TableHead>
              <TableHead className='w-32'>RAG 状态</TableHead>
              <TableHead className='w-44'>更新时间</TableHead>
              <TableHead className='w-32 text-right'>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className='h-32 text-center'>
                  加载中...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className='h-32 text-center text-muted-foreground'
                >
                  暂无可展示的思维导图
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const tags = splitTags(row.tags)
                const rag = ragStatusMeta(row)
                return (
                  <TableRow key={row.id}>
                    <TableCell className='max-w-[420px]'>
                      <button
                        type='button'
                        className='block max-w-full text-left'
                        onClick={() => openEditor(row.id)}
                      >
                        <span className='block truncate font-medium text-foreground'>
                          {row.title}
                        </span>
                        {row.summary && (
                          <span className='mt-0.5 block truncate text-xs text-muted-foreground'>
                            {row.summary}
                          </span>
                        )}
                      </button>
                    </TableCell>
                    <TableCell>
                      {tags.length === 0 ? (
                        <span className='text-xs text-muted-foreground'>-</span>
                      ) : (
                        <div className='flex flex-wrap items-center gap-1'>
                          {tags.slice(0, 3).map((tag) => (
                            <Badge
                              key={tag}
                              variant='outline'
                              className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                            >
                              #{tag}
                            </Badge>
                          ))}
                          {tags.length > 3 && (
                            <span className='text-[10px] text-muted-foreground'>
                              +{tags.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='text-sm text-muted-foreground'>
                      {row.nodeCount ?? 0}
                    </TableCell>
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className='inline-flex cursor-default items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground'>
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                rag.dotClassName
                              )}
                            />
                            {rag.text}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent
                          side='bottom'
                          className='max-w-64 break-words'
                        >
                          {rag.label}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell className='font-mono text-xs text-muted-foreground'>
                      {formatMindMapTime(row.updateTime)}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex items-center justify-end gap-1'>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground'
                              onClick={() => openEditor(row.id)}
                            >
                              <Pencil className='size-4' />
                              <span className='sr-only'>编辑</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>编辑</TooltipContent>
                        </Tooltip>
                        {row.syncRag === '1' && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                className='size-8 text-muted-foreground'
                                disabled={
                                  resyncMutation.isPending &&
                                  resyncMutation.variables === row.id
                                }
                                onClick={() =>
                                  row.id != null &&
                                  resyncMutation.mutate(row.id)
                                }
                              >
                                <RefreshCw
                                  className={cn(
                                    'size-4',
                                    resyncMutation.isPending &&
                                      resyncMutation.variables === row.id &&
                                      'animate-spin'
                                  )}
                                />
                                <span className='sr-only'>重新同步</span>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>重新同步 RAG</TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className='size-4' />
                              <span className='sr-only'>删除</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>删除</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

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

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除思维导图'
        desc={`确定删除「${deleteTarget?.title ?? ''}」吗？已入库的文档与检索索引会一并清理。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget?.id != null) {
            deleteMutation.mutate(deleteTarget.id)
          }
        }}
      />
    </PageShell>
  )
}
