import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@/admin/compat/router'
import { FileText, Loader2 } from 'lucide-react'
import { listKbDocuments, listKbSpaces } from '@/admin/pw-api/kb'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { formatBytes, formatDate } from '@/admin/pw-lib/format'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { ToolSheet } from './tool-sheet'

const ingestStatusText: Record<string, string> = {
  pending: '待摄取',
  processing: '摄取中',
  completed: '已完成',
  failed: '失败',
}

const ingestStatusClass: Record<string, string> = {
  pending:
    'border border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  processing:
    'border border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  completed:
    'border border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  failed:
    'border border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
}

/** 知识库空间与文档:轻量浏览,选中空间后回到对话继续提问 */
export function KbToolSheet() {
  const navigate = useNavigate()
  const activeTool = useWorkspaceStore((s) => s.workspace.activeTool)
  const closeTool = useWorkspaceStore((s) => s.workspace.closeTool)
  const selectSpace = useWorkspaceStore((s) => s.workspace.setSpaceId)
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined)
  const [query, setQuery] = useState('')
  const open = activeTool === 'kb'

  const spacesQuery = useQuery({
    queryKey: ['kbSpaces', 'options'],
    queryFn: () => listKbSpaces({ pageNum: 1, pageSize: 100, status: '0' }),
    staleTime: 60 * 1000,
    enabled: open,
  })
  const spaces = spacesQuery.data?.rows ?? []
  const effectiveSpaceId = selectedId ?? spaces[0]?.id
  const currentSpace = spaces.find((space) => space.id === effectiveSpaceId)

  const documentsQuery = useQuery({
    queryKey: ['workspaceKbDocuments', effectiveSpaceId, query],
    queryFn: () =>
      listKbDocuments({
        pageNum: 1,
        pageSize: 50,
        spaceId: effectiveSpaceId,
        fileName: query.trim() || undefined,
      }),
    enabled: open && Boolean(effectiveSpaceId),
    refetchInterval: (result) => {
      const rows = result.state.data?.rows ?? []
      return rows.some(
        (row) =>
          row.ingestStatus === 'pending' || row.ingestStatus === 'processing'
      )
        ? 3000
        : false
    },
  })
  const documents = documentsQuery.data?.rows ?? []

  return (
    <ToolSheet
      open={open}
      onClose={closeTool}
      title='知识库空间与文档'
      description='浏览空间与入库状态；完整上传/删除仍在后台管理'
    >
      <div className='shrink-0 space-y-2 border-b border-border px-4 py-3'>
        {spacesQuery.isLoading ? (
          <p className='flex items-center gap-2 text-xs text-muted-foreground'>
            <Loader2 className='size-3.5 animate-spin' />
            加载空间...
          </p>
        ) : spaces.length === 0 ? (
          <p className='text-xs text-muted-foreground'>
            暂无可用空间，请先到后台创建并上传文档。
          </p>
        ) : (
          <div className='flex flex-wrap gap-1.5'>
            {spaces.map((space) => (
              <button
                key={space.id}
                type='button'
                onClick={() => setSelectedId(space.id)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs transition-colors',
                  space.id === effectiveSpaceId
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-muted-foreground hover:border-zinc-300 hover:bg-accent hover:text-accent-foreground dark:hover:border-[#3A3A42]'
                )}
              >
                {space.name}
              </button>
            ))}
          </div>
        )}
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='搜索文档名'
          className='h-8 text-xs'
          aria-label='搜索文档'
        />
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto px-4 py-3'>
        {!effectiveSpaceId ? null : documentsQuery.isLoading ? (
          <p className='flex items-center gap-2 text-xs text-muted-foreground'>
            <Loader2 className='size-3.5 animate-spin' />
            加载文档...
          </p>
        ) : documents.length === 0 ? (
          <p className='py-8 text-center text-xs text-muted-foreground'>
            {query ? '没有匹配的文档' : '该空间还没有文档'}
          </p>
        ) : (
          <ul className='space-y-1.5'>
            {documents.map((document) => (
              <li
                key={document.id}
                className='rounded-xl border border-border bg-card px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'
              >
                <div className='flex items-center gap-2'>
                  <FileText className='size-3.5 shrink-0 text-muted-foreground' />
                  <span className='min-w-0 flex-1 truncate text-sm text-foreground'>
                    {document.fileName || '未命名文档'}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-1.5 py-0.5 text-[10px]',
                      ingestStatusClass[document.ingestStatus ?? ''] ??
                        'border border-border bg-muted text-muted-foreground'
                    )}
                  >
                    {ingestStatusText[document.ingestStatus ?? ''] ?? '未知'}
                  </span>
                </div>
                <p className='mt-1 font-mono text-[11px] text-muted-foreground'>
                  {document.chunkCount ?? 0} 切片 ·{' '}
                  {formatBytes(document.fileSize)} ·{' '}
                  {formatDate(document.createTime)}
                </p>
                {document.errorMsg && (
                  <p className='mt-1 line-clamp-2 text-[11px] text-destructive'>
                    {document.errorMsg}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='shrink-0 border-t border-border px-4 py-3'>
        <div className='flex gap-2'>
          <Button
            type='button'
            disabled={!effectiveSpaceId}
            onClick={() => {
              if (effectiveSpaceId !== undefined) selectSpace(effectiveSpaceId)
              closeTool()
              // 提问入口在对话页:从其它工作台页面选择空间后跳回
              void navigate({ to: '/' })
            }}
            className='flex-1 bg-primary text-primary-foreground hover:bg-primary/90'
          >
            用此空间提问
          </Button>
          <Button asChild variant='outline'>
            <Link to='/kb/document'>管理文档</Link>
          </Button>
        </div>
        <p className='mt-2 truncate text-center text-[11px] text-muted-foreground'>
          {currentSpace?.name ?? '未选择空间'}
        </p>
      </div>
    </ToolSheet>
  )
}
