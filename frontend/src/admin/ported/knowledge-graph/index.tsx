import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import {
  ArrowRight,
  Loader2,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteKnowledgeGraph,
  listKnowledgeGraphs,
  type KnowledgeGraphSummary,
} from '@/admin/pw-api/knowledge-graph'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { PageShell } from '@/admin/components/layout/page-shell'
import { GraphFormDialog } from './components/graph-form-dialog'

function formatUpdatedAt(value?: string): string {
  if (!value) return '刚刚'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

/**
 * 知识图谱列表页:管理图谱元信息,并进入对应画布。
 */
export function KnowledgeGraphListPage() {
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<{
    open: boolean
    graph: KnowledgeGraphSummary | null
  }>({ open: false, graph: null })
  const [deleteTarget, setDeleteTarget] =
    useState<KnowledgeGraphSummary | null>(null)

  const graphsQuery = useQuery({
    queryKey: ['knowledgeGraphs'],
    queryFn: listKnowledgeGraphs,
  })

  const deleteMutation = useMutation({
    mutationFn: (graphId: number) => deleteKnowledgeGraph(graphId),
    onSuccess: () => {
      toast.success('图谱已删除')
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['knowledgeGraphs'] })
    },
  })

  const graphs = graphsQuery.data ?? []

  return (
    <PageShell
      title='知识图谱'
      description='用一条主轴与左右交替的分支，梳理学习路线、技术体系与知识脉络'
      actions={
        <div className='flex items-center gap-2'>
          <Button asChild variant='outline' className='gap-1.5'>
            <Link to='/knowledge-graph/plan'>
              <Sparkles className='size-4' />
              AI 规划
            </Link>
          </Button>
          <Button
            type='button'
            className='gap-1.5'
            onClick={() => setDialog({ open: true, graph: null })}
          >
            <Plus className='size-4' />
            新建图谱
          </Button>
        </div>
      }
    >
      <div className='flex min-h-[calc(100vh-200px)] flex-col gap-4'>
        {graphsQuery.isPending ? (
          <div className='flex h-64 items-center justify-center rounded-xl border border-dashed'>
            <Loader2 className='size-5 animate-spin text-muted-foreground' />
          </div>
        ) : graphsQuery.isError ? (
          <div className='flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center'>
            <p className='text-sm text-muted-foreground'>图谱列表加载失败</p>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='gap-1.5'
              onClick={() => void graphsQuery.refetch()}
            >
              <RefreshCw className='size-3.5' />
              重试
            </Button>
          </div>
        ) : graphs.length === 0 ? (
          <div className='flex min-h-[360px] flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 text-center'>
            <div className='flex size-11 items-center justify-center rounded-xl border bg-card text-muted-foreground'>
              <Network className='size-5' />
            </div>
            <div className='space-y-1'>
              <h3 className='text-sm font-semibold'>还没有知识图谱</h3>
              <p className='text-sm text-muted-foreground'>
                新建一张图谱，从第一个主轴阶段开始搭建你的知识路线。
              </p>
            </div>
            <Button
              type='button'
              size='sm'
              className='mt-1 gap-1.5'
              onClick={() => setDialog({ open: true, graph: null })}
            >
              <Plus className='size-4' />
              新建图谱
            </Button>
          </div>
        ) : (
          <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
            {graphs.map((graph) => (
              <article
                key={graph.id}
                className='group flex flex-col rounded-2xl border border-border/80 bg-card p-5 transition-[border-color,box-shadow] hover:border-border hover:shadow-[0_12px_32px_-24px_rgba(15,23,42,0.35)]'
              >
                <div className='flex items-start justify-between gap-3'>
                  <div className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#123c30]/[0.07] text-[#123c30] dark:bg-emerald-400/10 dark:text-emerald-300'>
                    <Network className='size-5' />
                  </div>
                  <div className='flex items-center gap-1'>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-8 text-muted-foreground hover:text-foreground'
                      aria-label={`编辑图谱 ${graph.title}`}
                      onClick={() => setDialog({ open: true, graph })}
                    >
                      <Pencil className='size-3.5' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      className='size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                      aria-label={`删除图谱 ${graph.title}`}
                      onClick={() => setDeleteTarget(graph)}
                    >
                      <Trash2 className='size-3.5' />
                    </Button>
                  </div>
                </div>

                <h3 className='mt-4 line-clamp-1 text-base font-semibold tracking-tight'>
                  {graph.title}
                </h3>
                <p className='mt-1.5 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground'>
                  {graph.description || '暂无简介'}
                </p>

                <div className='mt-4 flex flex-wrap items-center gap-1.5'>
                  <Badge
                    variant='outline'
                    className='rounded-full text-[11px] font-normal text-muted-foreground'
                  >
                    {graph.mainCount} 个阶段
                  </Badge>
                  <Badge
                    variant='outline'
                    className='rounded-full text-[11px] font-normal text-muted-foreground'
                  >
                    {graph.nodeCount} 个节点
                  </Badge>
                </div>

                <div className='mt-5 flex items-center justify-between gap-3 border-t pt-4'>
                  <span className='truncate text-[11px] text-muted-foreground'>
                    {formatUpdatedAt(graph.updateTime ?? graph.createTime)} 更新
                  </span>
                  <Button
                    asChild
                    size='sm'
                    variant='outline'
                    className='gap-1.5'
                  >
                    <Link
                      to='/knowledge-graph/$graphId'
                      params={{ graphId: String(graph.id) }}
                    >
                      打开画布
                      <ArrowRight className='size-3.5' />
                    </Link>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <GraphFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}
        graph={dialog.graph}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null)
        }}
        title='删除图谱'
        desc={
          <>
            删除「{deleteTarget?.title}
            」会同时移除其中全部阶段与分支节点，且不可恢复。
          </>
        }
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </PageShell>
  )
}
