import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Copy,
  ExternalLink,
  Eye,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteOss, downloadOss, listOss, uploadOss } from '@/admin/pw-api/oss'
import type { OssVo } from '@/admin/pw-api/types'
import { fetchOssRaw } from '@/admin/api/system'
import { formatBytes, formatDate } from '@/admin/pw-lib/format'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import { cn } from '@/admin/pw-lib/utils'

function isImage(file: OssVo) {
  return file.contentType?.startsWith('image/') ?? false
}

type PreviewState = {
  file: OssVo
  url: string
  kind: 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'other'
}

/** 按内容类型推断预览方式 */
function previewKind(file: OssVo): PreviewState['kind'] {
  const ct = file.contentType ?? ''
  const suffix = (file.fileSuffix ?? '').toLowerCase()
  if (ct.startsWith('image/')) return 'image'
  if (ct.startsWith('video/')) return 'video'
  if (ct.startsWith('audio/')) return 'audio'
  if (ct === 'application/pdf' || suffix === '.pdf') return 'pdf'
  if (
    ct.startsWith('text/') ||
    ct.includes('json') ||
    ct.includes('xml') ||
    ['.md', '.txt', '.json', '.xml', '.yml', '.yaml', '.csv', '.log'].includes(suffix)
  )
    return 'text'
  return 'other'
}

export function OssManagement() {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState({
    originalName: '',
    fileSuffix: '',
    storageName: '',
  })
  const [searchApplied, setSearchApplied] = useState({
    originalName: '',
    fileSuffix: '',
    storageName: '',
  })
  const [dir, setDir] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [deleteTarget, setDeleteTarget] = useState<OssVo | null>(null)
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<number[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [preview, setPreview] = useState<PreviewState | null>(null)

  // 防抖 300ms 后生效查询条件
  useEffect(() => {
    const timer = setTimeout(() => setSearchApplied(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['oss', pagination, searchApplied],
    queryFn: () =>
      listOss({
        ...pagination,
        originalName: searchApplied.originalName || undefined,
        fileSuffix: searchApplied.fileSuffix || undefined,
        storageName: searchApplied.storageName || undefined,
      }),
    placeholderData: (prev) => prev,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // 翻页/筛选后清空选择，避免跨页误删
  useEffect(() => {
    setSelected([])
  }, [pagination.pageNum, pagination.pageSize, searchApplied])

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadOss(file, dir || undefined),
    onSuccess: (vo) => {
      toast.success(`上传成功:${vo.originalName}`)
      queryClient.invalidateQueries({ queryKey: ['oss'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (ossId: number) => deleteOss(ossId),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['oss'] })
    },
  })

  const batchDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteOss(ids),
    onSuccess: () => {
      toast.success(`已删除 ${selected.length} 个文件`)
      setBatchDeleteOpen(false)
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['oss'] })
    },
  })

  const copyUrl = async (file: OssVo) => {
    try {
      await navigator.clipboard.writeText(file.url)
      if (file.urlType === 'presign') {
        toast.success('链接已复制（预签名链接有效期有限，请尽快使用）')
      } else {
        toast.success('链接已复制')
      }
    } catch {
      toast.error('复制失败,请手动复制')
    }
  }

  const download = async (file: OssVo) => {
    try {
      // 后端返回下载链接(public-read 配置下即存储 URL)
      const url = await downloadOss(file.ossId)
      window.open(url, '_blank', 'noopener')
    } catch {
      // 拦截器已 toast
    }
  }

  const openPreview = async (file: OssVo) => {
    try {
      const blob = await fetchOssRaw(file.ossId)
      setPreview({ file, url: URL.createObjectURL(blob), kind: previewKind(file) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '预览失败')
    }
  }

  // 关闭预览时释放 Blob URL
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview.url)
  }, [preview])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length) return
    Array.from(files).forEach((f) => uploadMutation.mutate(f))
    e.target.value = ''
  }

  const uploadFiles = (files: FileList | File[]) =>
    Array.from(files).forEach((f) => uploadMutation.mutate(f))

  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.ossId))

  return (
    <PageShell
      title='文件管理'
      description='对象存储(OSS)文件上传与管理'
      actions={
        <div className='flex items-center gap-2'>
          <Input
            placeholder='子目录(可选)'
            className='h-9 w-36'
            value={dir}
            onChange={(e) => setDir(e.target.value)}
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadMutation.isPending}
          >
            <Upload />
            {uploadMutation.isPending ? '上传中...' : '上传文件'}
          </Button>
        </div>
      }
    >
      <input
        ref={fileInputRef}
        type='file'
        multiple
        className='hidden'
        onChange={handleFileChange}
        aria-label='选择文件'
      />

      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='原始文件名'
          className='w-48'
          value={search.originalName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, originalName: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Input
          placeholder='后缀(如 .png)'
          className='w-36'
          value={search.fileSuffix}
          onChange={(e) => {
            setSearch((s) => ({ ...s, fileSuffix: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Input
          placeholder='存储名称'
          className='w-36'
          value={search.storageName}
          onChange={(e) => {
            setSearch((s) => ({ ...s, storageName: e.target.value }))
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        />
        <Button
          variant='outline'
          onClick={() => {
            setSearch({ originalName: '', fileSuffix: '', storageName: '' })
            setPagination((p) => ({ ...p, pageNum: 1 }))
          }}
        >
          <RotateCcw />
          重置
        </Button>
        {selected.length > 0 && (
          <Button
            variant='destructive'
            size='sm'
            className='ml-auto'
            onClick={() => setBatchDeleteOpen(true)}
            disabled={batchDeleteMutation.isPending}
          >
            <Trash2 />
            批量删除({selected.length})
          </Button>
        )}
      </div>

      <div
        className={cn(
          '-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6',
          dragOver && 'rounded-lg outline-2 outline-dashed outline-primary/50'
        )}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files)
        }}
      >
        <div className='min-w-[900px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-10'>
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(v) =>
                      setSelected(v === true ? rows.map((r) => r.ossId) : [])
                    }
                    aria-label='全选本页'
                  />
                </TableHead>
                <TableHead className='w-16'>预览</TableHead>
                <TableHead>文件名</TableHead>
                <TableHead className='w-24'>类型</TableHead>
                <TableHead className='w-24'>大小</TableHead>
                <TableHead>存储路径</TableHead>
                <TableHead>上传时间</TableHead>
                <TableHead className='w-44 text-right'>操作</TableHead>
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
                    暂无数据,可将文件拖拽到此处上传
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow
                    key={row.ossId}
                    data-state={selected.includes(row.ossId) ? 'selected' : undefined}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(row.ossId)}
                        onCheckedChange={(v) =>
                          setSelected((s) =>
                            v === true
                              ? [...s, row.ossId]
                              : s.filter((id) => id !== row.ossId)
                          )
                        }
                        aria-label={`选择 ${row.originalName}`}
                      />
                    </TableCell>
                    <TableCell>
                      {isImage(row) ? (
                        <img
                          src={row.url}
                          alt={row.originalName}
                          className='size-10 rounded border object-cover'
                          loading='lazy'
                        />
                      ) : (
                        <div className='flex size-10 items-center justify-center rounded border text-xs text-muted-foreground'>
                          {row.fileSuffix?.replace('.', '').toUpperCase() || 'FILE'}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='max-w-56 truncate font-medium'>
                      {row.originalName}
                    </TableCell>
                    <TableCell>
                      <Badge variant='outline' className='font-mono'>
                        {row.contentType || row.fileSuffix || '-'}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatBytes(row.size)}</TableCell>
                    <TableCell className='max-w-52 truncate font-mono text-xs text-muted-foreground'>
                      {row.fileName}
                    </TableCell>
                    <TableCell>{formatDate(row.createTime)}</TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => void openPreview(row)}
                        >
                          <Eye className='size-3.5' />
                          预览
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => copyUrl(row)}
                        >
                          <Copy className='size-3.5' />
                          复制链接
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => download(row)}
                        >
                          <ExternalLink className='size-3.5' />
                          下载
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-destructive text-xs hover:text-destructive'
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
        <ServerPagination
          total={total}
          pageNum={pagination.pageNum}
          pageSize={pagination.pageSize}
          disabled={isFetching}
          className='mt-3'
          onPageChange={(pageNum) => setPagination((p) => ({ ...p, pageNum }))}
          onPageSizeChange={(pageSize) => setPagination({ pageNum: 1, pageSize })}
        />
      </div>

      {/* 在线预览 */}
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className='sm:max-w-3xl'>
          <DialogHeader>
            <DialogTitle className='truncate pr-6'>
              {preview?.file.originalName}
            </DialogTitle>
          </DialogHeader>
          {preview?.kind === 'image' && (
            <img
              src={preview.url}
              alt={preview.file.originalName}
              className='max-h-[70vh] w-full rounded-lg object-contain'
            />
          )}
          {preview?.kind === 'video' && (
            <video src={preview.url} controls className='max-h-[70vh] w-full rounded-lg' />
          )}
          {preview?.kind === 'audio' && (
            <audio src={preview.url} controls className='w-full' />
          )}
          {preview?.kind === 'pdf' && (
            <iframe
              src={preview.url}
              title={preview.file.originalName}
              className='h-[70vh] w-full rounded-lg border'
            />
          )}
          {preview?.kind === 'text' && <TextPreview url={preview.url} />}
          {preview?.kind === 'other' && (
            <p className='py-8 text-center text-sm text-muted-foreground'>
              该文件类型暂不支持在线预览，请下载后查看
            </p>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除文件'
        desc={`确定要删除「${deleteTarget?.originalName ?? ''}」吗?存储对象与记录将一并删除。`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.ossId)
        }
      />

      <ConfirmDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        title='批量删除文件'
        desc={`确定要删除选中的 ${selected.length} 个文件吗?存储对象与记录将一并删除。`}
        confirmText='删除'
        destructive
        isLoading={batchDeleteMutation.isPending}
        handleConfirm={() => batchDeleteMutation.mutate(selected)}
      />
    </PageShell>
  )
}

/** 文本类预览：读取 Blob 前 200KB 渲染为纯文本 */
function TextPreview({ url }: { url: string }) {
  const [text, setText] = useState('')
  useEffect(() => {
    let alive = true
    fetch(url)
      .then((r) => r.text())
      .then((t) => {
        if (alive) setText(t.slice(0, 200 * 1024))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [url])
  return (
    <pre className='h-[70vh] overflow-auto rounded-lg border bg-muted/30 p-4 text-xs leading-5'>
      {text || '加载中...'}
    </pre>
  )
}
