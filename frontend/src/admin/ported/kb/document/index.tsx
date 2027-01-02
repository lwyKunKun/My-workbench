import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FileUp,
  Layers,
  ListTree,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteKbDocuments,
  getIngestQueueStatus,
  listKbDocuments,
  listKbSpaces,
  retryKbDocument,
  uploadKbDocument,
} from '@/admin/pw-api/kb'
import type {
  KbDocument,
  KbIngestQueueStatus,
  KbUploadResultType,
} from '@/admin/pw-api/types'
import { formatBytes, formatDate } from '@/admin/pw-lib/format'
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
import { ChunkPreviewDialog } from './components/chunk-preview-dialog'
import { KbEvalDialog } from './components/kb-eval-dialog'

const ACCEPT = '.md,.markdown,.txt,.pdf,.doc,.docx,.html,.htm'

const ingestStatusText: Record<string, string> = {
  pending: '待摄取',
  processing: '摄取中',
  completed: '已完成',
  failed: '失败',
}

/** 文档来源：wiki_sync=Wiki 主目录同步 / raw_sync=raw 原文同步 / upload=手动上传 */
const sourceTypeText: Record<string, string> = {
  wiki_sync: 'Wiki 同步',
  raw_sync: 'raw 同步',
  upload: '上传',
}

const ingestStatusClass: Record<string, string> = {
  pending:
    'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  processing:
    'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  completed:
    'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  failed: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
}

interface PendingUpload {
  file: File
  type: Exclude<KbUploadResultType, 'ACCEPTED'>
  message: string
}

export function KbDocumentManagement() {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [spaceId, setSpaceId] = useState<number | undefined>(undefined)
  const [search, setSearch] = useState({ fileName: '', ingestStatus: '' })
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [deleteTarget, setDeleteTarget] = useState<KbDocument | null>(null)
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null)
  const [chunkTarget, setChunkTarget] = useState<KbDocument | null>(null)
  const [reingestTarget, setReingestTarget] = useState<KbDocument | null>(null)
  const [evalOpen, setEvalOpen] = useState(false)

  const spacesQuery = useQuery({
    queryKey: ['kbSpaces', 'options'],
    queryFn: () => listKbSpaces({ pageNum: 1, pageSize: 100, status: '0' }),
    staleTime: 60 * 1000,
  })
  const spaces = spacesQuery.data?.rows ?? []
  // 默认选中第一个可用空间(派生值,避免在 effect 中 setState)
  const effectiveSpaceId = spaceId ?? spaces[0]?.id

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['kbDocuments', effectiveSpaceId, pagination, search],
    queryFn: () =>
      listKbDocuments({
        ...pagination,
        spaceId: effectiveSpaceId,
        fileName: search.fileName || undefined,
        ingestStatus: search.ingestStatus || undefined,
      }),
    placeholderData: (prev) => prev,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      return rows.some(
        (row) =>
          row.ingestStatus === 'pending' || row.ingestStatus === 'processing'
      )
        ? 3000
        : false
    },
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 摄取队列观测:任一文档待摄取/摄取中时 3s 轮询
  const queueQuery = useQuery({
    queryKey: ['kbQueueStatus'],
    queryFn: getIngestQueueStatus,
    refetchInterval: (query) => {
      const status: KbIngestQueueStatus | undefined = query.state.data
      const busyRows = rows.some(
        (row) =>
          row.ingestStatus === 'pending' || row.ingestStatus === 'processing'
      )
      return (status != null && (status.pending > 0 || status.processing > 0)) ||
        busyRows
        ? 3000
        : false
    },
  })
  const queue = queueQuery.data

  const uploadMutation = useMutation({
    mutationFn: (input: { file: File; overwrite?: boolean; force?: boolean }) =>
      uploadKbDocument(effectiveSpaceId!, input.file, {
        overwrite: input.overwrite,
        force: input.force,
      }),
    onSuccess: (result, input) => {
      if (result.result === 'ACCEPTED') {
        toast.success(result.message || '已提交摄取')
        queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
        return
      }
      setPendingUpload({
        file: input.file,
        type: result.result,
        message: result.message || '需要确认后继续',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteKbDocuments(id),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
      queryClient.invalidateQueries({ queryKey: ['kbQueueStatus'] })
    },
  })

  const retryMutation = useMutation({
    mutationFn: (id: number) => retryKbDocument(id),
    onSuccess: () => {
      toast.success('已重新提交摄取')
      setReingestTarget(null)
      queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
      queryClient.invalidateQueries({ queryKey: ['kbQueueStatus'] })
    },
  })

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    if (!effectiveSpaceId) {
      toast.error('请先选择知识库空间')
      return
    }
    const file = files[0]
    uploadMutation.mutate({ file })
  }

  const confirmUpload = () => {
    if (!pendingUpload) return
    const target = pendingUpload
    setPendingUpload(null)
    uploadMutation.mutate({
      file: target.file,
      force: target.type === 'DUPLICATE',
      overwrite: target.type === 'NAME_CONFLICT',
    })
  }

  return (
    <PageShell
      title='知识库文档'
      description='上传后自动解析、切片并建立向量/全文双索引;失败可重试,同名默认覆盖'
      actions={
        <div className='flex items-center gap-2'>
          {queue && (
            <div className='hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex'>
              <span className='inline-flex items-center gap-1'>
                <span className='size-1.5 rounded-full bg-amber-500' />
                待摄取 {queue.pending}
              </span>
              <span className='inline-flex items-center gap-1'>
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    queue.processing > 0
                      ? 'animate-pulse bg-amber-500'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                  )}
                />
                摄取中 {queue.processing}
              </span>
              <span className='inline-flex items-center gap-1'>
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    queue.failed > 0
                      ? 'bg-rose-500'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                  )}
                />
                失败 {queue.failed}
              </span>
              <span className='inline-flex items-center gap-1'>
                运行 {queue.running}
              </span>
            </div>
          )}
          <Button
            variant='outline'
            onClick={() => setEvalOpen(true)}
          >
            <ListTree />
            检索评测
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              queryClient.invalidateQueries({ queryKey: ['kbDocuments'] })
            }
          >
            <RefreshCw />
            刷新
          </Button>
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={!effectiveSpaceId || uploadMutation.isPending}
          >
            <FileUp />
            {uploadMutation.isPending ? '上传中...' : '上传文档'}
          </Button>
          <input
            ref={fileInputRef}
            type='file'
            accept={ACCEPT}
            className='hidden'
            onChange={(e) => {
              handleFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Select
          value={effectiveSpaceId ? String(effectiveSpaceId) : ''}
          onValueChange={(v) => {
            setSpaceId(Number(v))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-48'>
            <SelectValue placeholder='选择空间' />
          </SelectTrigger>
          <SelectContent>
            {spaces.length === 0 ? (
              <SelectItem value='none' disabled>
                暂无可用空间
              </SelectItem>
            ) : (
              spaces.map((space) => (
                <SelectItem key={space.id} value={String(space.id)}>
                  {space.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        <Input
          placeholder='文件名'
          className='w-56'
          value={search.fileName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, fileName: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Select
          value={search.ingestStatus || 'all'}
          onValueChange={(v) => {
            setSearch((s) => ({
              ...s,
              ingestStatus: v === 'all' ? '' : v,
            }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <SelectTrigger className='w-36'>
            <SelectValue placeholder='摄取状态' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部状态</SelectItem>
            <SelectItem value='pending'>待摄取</SelectItem>
            <SelectItem value='processing'>摄取中</SelectItem>
            <SelectItem value='completed'>已完成</SelectItem>
            <SelectItem value='failed'>失败</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant='outline'
          onClick={() => {
            setSearch({ fileName: '', ingestStatus: '' })
            setPagination({ pageNum: 1, pageSize: pagination.pageSize })
          }}
        >
          <RotateCcw />
          重置
        </Button>
        {isFetching && (
          <span className='text-xs text-muted-foreground'>刷新中...</span>
        )}
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[1180px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>文件名</TableHead>
                <TableHead className='w-20'>类型</TableHead>
                <TableHead className='w-24'>大小</TableHead>
                <TableHead className='w-24'>来源</TableHead>
                <TableHead className='w-24'>摄取状态</TableHead>
                <TableHead className='w-20'>切片数</TableHead>
                <TableHead>错误信息</TableHead>
                <TableHead className='w-44'>创建时间</TableHead>
                <TableHead className='w-40 text-right'>操作</TableHead>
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
                    暂无数据,请先上传文档
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className='max-w-[280px] truncate font-medium'>
                      {row.fileName}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.fileType || '-'}
                    </TableCell>
                    <TableCell>{formatBytes(row.fileSize)}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {sourceTypeText[row.sourceType ?? 'upload'] ?? '上传'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          ingestStatusClass[row.ingestStatus ?? 'pending']
                        }
                      >
                        {ingestStatusText[row.ingestStatus ?? 'pending'] ??
                          row.ingestStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>{row.chunkCount ?? 0}</TableCell>
                    <TableCell
                      className='max-w-[260px] truncate text-muted-foreground'
                      title={row.errorMsg || undefined}
                    >
                      {row.errorMsg || '-'}
                    </TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setChunkTarget(row)}
                        >
                          <Layers className='size-3.5' />
                          切片
                        </Button>
                        {row.ingestStatus !== 'processing' && (
                          <Button
                            variant='ghost'
                            size='sm'
                            className='h-8 px-2 text-xs'
                            disabled={retryMutation.isPending}
                            onClick={() => {
                              if (row.ingestStatus === 'failed') {
                                retryMutation.mutate(row.id!)
                                return
                              }
                              setReingestTarget(row)
                            }}
                          >
                            <RefreshCw className='size-3.5' />
                            {row.ingestStatus === 'failed' ? '重试' : '重新摄取'}
                          </Button>
                        )}
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs text-destructive hover:text-destructive'
                          onClick={() => setDeleteTarget(row)}
                          disabled={row.ingestStatus === 'processing'}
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

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除文档'
        desc={`确定要删除文档「${deleteTarget?.fileName ?? ''}」吗?对应的向量、OSS 文件与记录会一并删除。`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.id!)
        }
      />
      <ConfirmDialog
        open={!!reingestTarget}
        onOpenChange={(open) => !open && setReingestTarget(null)}
        title='重新摄取'
        desc={`确定对文档「${reingestTarget?.fileName ?? ''}」重新摄取吗?会清空既有向量后重新下载、切片并重建索引(消耗 embedding 调用)。`}
        confirmText='重新摄取'
        isLoading={retryMutation.isPending}
        handleConfirm={() =>
          reingestTarget && retryMutation.mutate(reingestTarget.id!)
        }
      />
      <ChunkPreviewDialog
        open={chunkTarget != null}
        onOpenChange={(open) => {
          if (!open) setChunkTarget(null)
        }}
        doc={chunkTarget}
      />
      <KbEvalDialog open={evalOpen} onOpenChange={setEvalOpen} />
      <ConfirmDialog
        open={!!pendingUpload}
        onOpenChange={(open) => !open && setPendingUpload(null)}
        title={
          pendingUpload?.type === 'DUPLICATE'
            ? '文档内容未变更'
            : '检测到同名文档'
        }
        desc={
          pendingUpload?.type === 'DUPLICATE'
            ? '同空间内已存在内容完全相同的文档。是否需要强制重新摄取(清空旧向量后重灌)?'
            : '同空间内已存在同名但内容不同的文档。默认覆盖更新:删除旧文档与旧向量后摄取新版本,是否继续?'
        }
        confirmText={
          pendingUpload?.type === 'DUPLICATE' ? '强制重灌' : '覆盖更新'
        }
        destructive={pendingUpload?.type === 'NAME_CONFLICT'}
        isLoading={uploadMutation.isPending}
        handleConfirm={confirmUpload}
      />
    </PageShell>
  )
}
