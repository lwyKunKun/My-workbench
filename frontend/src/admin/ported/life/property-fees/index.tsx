import { useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Folder, Search, Upload, Eye, Download, Trash2, ArrowLeft, FolderPlus } from 'lucide-react'
import { toast } from 'sonner'
import { listOss, uploadOss, downloadOss, deleteOss } from '@/admin/pw-api/oss'
import {
  listPropertyFeeDirs, createPropertyFeeDir, deletePropertyFeeDir,
} from '@/admin/pw-api/life'
import { fetchOssRaw } from '@/admin/api/system'
import type { OssVo } from '@/admin/pw-api/types'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/admin/components/ui/table'
import { formatBytes, formatDate } from '@/admin/pw-lib/format'

/** OSS 中物业费归档的对象键前缀，其下第一级为年份文件夹（物业费/2026/…） */
const OSS_PREFIX = '物业费/'

type PreviewState = { file: OssVo; url: string; kind: 'image' | 'pdf' | 'other' }

/** 物业费档案：文件夹/文件形式浏览自己在 OSS 上传的收据，按年份目录归档 */
export function PropertyFeesPage() {
  const queryClient = useQueryClient()
  /** 当前所在目录（相对前缀内，如 2026 或 2026/水费；'' = 根） */
  const [cwd, setCwd] = useState('')
  const [keyword, setKeyword] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [mkdirOpen, setMkdirOpen] = useState(false)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const previewUrlRef = useRef<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['propertyFeesOss'],
    queryFn: () => listOss({ fileNamePrefix: OSS_PREFIX, pageNum: 1, pageSize: 100 }),
  })

  /** 已登记的空文件夹（相对路径），与对象键推导目录合并展示 */
  const { data: dbDirs } = useQuery({
    queryKey: ['propertyFeeDirs'],
    queryFn: listPropertyFeeDirs,
  })

  const rows = useMemo(() => data?.rows ?? [], [data])
  const searching = keyword.trim().length > 0

  /** 解析对象键：物业费/2026/水费/xx.png → { dir: '2026/水费', name: 'xx.png' } */
  const located = useMemo(
    () => rows.map((f) => ({ f, ...parseKey(f) })),
    [rows],
  )

  /**
   * 当前目录下的直接子文件夹 = 对象键推导 ∪ 库登记（空文件夹），去重。
   * fromDb=库登记的可删除；仅由文件推导的目录删文件后自然消失。
   */
  const subdirs = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const item of located) {
      if (searching) continue
      const prefix = cwd ? cwd + '/' : ''
      if (item.dir.startsWith(prefix)) {
        const first = item.dir.slice(prefix.length).split('/')[0]
        if (first) map.set(first, map.get(first) ?? false)
      }
    }
    for (const p of dbDirs ?? []) {
      if (searching) break
      const prefix = cwd ? cwd + '/' : ''
      if (p.startsWith(prefix)) {
        const rest = p.slice(prefix.length)
        if (rest && !rest.includes('/')) map.set(rest, true)
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'zh-CN', { numeric: true }))
      .map(([name, fromDb]) => ({ name, fromDb }))
  }, [located, dbDirs, cwd, keyword, searching])

  /** 当前目录下的文件；搜索时平铺全部匹配文件 */
  const files = useMemo(() => {
    const k = keyword.trim().toLowerCase()
    if (searching) {
      return located.filter((item) => !k || item.f.originalName.toLowerCase().includes(k))
    }
    return located.filter((item) => item.dir === cwd)
  }, [located, cwd, keyword, searching])

  /** 面包屑：物业费 / 2026 / 水费 */
  const crumbs = useMemo(() => {
    const list: { label: string; dir: string }[] = [{ label: '物业费', dir: '' }]
    let acc = ''
    for (const p of cwd.split('/').filter(Boolean)) {
      acc = acc ? `${acc}/${p}` : p
      list.push({ label: p, dir: acc })
    }
    return list
  }, [cwd])

  const closePreview = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = null
    setPreview(null)
  }

  const openPreview = async (file: OssVo) => {
    try {
      const blob = await fetchOssRaw(file.ossId)
      const url = URL.createObjectURL(blob)
      closePreview()
      previewUrlRef.current = url
      const ct = file.contentType ?? ''
      const kind: PreviewState['kind'] = ct.startsWith('image/')
        ? 'image'
        : ct === 'application/pdf' || (file.fileSuffix ?? '').toLowerCase() === 'pdf'
          ? 'pdf'
          : 'other'
      setPreview({ file, url, kind })
    } catch (e) {
      toast.error(String(e))
    }
  }

  const handleDownload = async (file: OssVo) => {
    try {
      const url = await downloadOss(file.ossId)
      window.open(url, '_blank', 'noopener')
    } catch (e) {
      toast.error(String(e))
    }
  }

  const handleDelete = async (file: OssVo) => {
    if (!window.confirm(`确定删除「${file.originalName}」？云端对象与记录将一并清理，且不可恢复。`)) return
    try {
      await deleteOss(file.ossId)
      toast.success('已删除')
      await queryClient.invalidateQueries({ queryKey: ['propertyFeesOss'] })
    } catch (e) {
      toast.error(String(e))
    }
  }

  const enterDir = (name: string) => setCwd(cwd ? `${cwd}/${name}` : name)

  /** 删除库登记的空文件夹（目录内有文件时后端会拒绝） */
  const handleDeleteDir = async (name: string) => {
    const full = cwd ? `${cwd}/${name}` : name
    if (!window.confirm(`确定删除空文件夹「${full}」？`)) return
    try {
      await deletePropertyFeeDir(full)
      toast.success('文件夹已删除')
      await queryClient.invalidateQueries({ queryKey: ['propertyFeeDirs'] })
    } catch (e) {
      toast.error(String(e))
    }
  }

  return (
    <PageShell
      title='物业费档案'
      description='收据图片 / PDF 自己上传，对象存储按年份文件夹归档，点进文件夹浏览'
      actions={
        <div className='flex items-center gap-2'>
          <div className='relative'>
            <Search className='absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder='搜索全部文件…'
              className='w-48 pl-8'
            />
          </div>
          <Button variant='outline' onClick={() => setMkdirOpen(true)}>
            <FolderPlus className='size-4' />
            新建文件夹
          </Button>
          <Button onClick={() => setUploadOpen(true)}>
            <Upload className='size-4' />
            上传收据
          </Button>
        </div>
      }
    >
      <div className='flex flex-1 flex-col gap-3'>
        {/* 面包屑导航 */}
        <div className='flex items-center gap-1 text-sm text-muted-foreground'>
          {cwd && (
            <Button
              variant='ghost' size='icon' className='size-7'
              onClick={() => setCwd(crumbs.length >= 2 ? crumbs[crumbs.length - 2].dir : '')}
              aria-label='返回上一级'
            >
              <ArrowLeft className='size-4' />
            </Button>
          )}
          {crumbs.map((c, i) => (
            <span key={c.dir} className='flex items-center gap-1'>
              {i > 0 && <span className='text-muted-foreground/60'>/</span>}
              <button
                type='button'
                className={i === crumbs.length - 1 ? 'font-medium text-foreground' : 'hover:text-foreground'}
                onClick={() => setCwd(c.dir)}
              >
                {c.label}
              </button>
            </span>
          ))}
        </div>

        <div className='rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead className='w-24'>类型</TableHead>
                <TableHead className='w-24'>大小</TableHead>
                <TableHead className='w-44'>上传时间</TableHead>
                <TableHead className='w-32 text-end'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className='py-8 text-center text-muted-foreground'>
                    加载中…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && subdirs.length === 0 && files.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className='py-8 text-center text-muted-foreground'>
                    {searching ? '无匹配文件' : '空文件夹，点「新建文件夹」建目录或「上传收据」归档'}
                  </TableCell>
                </TableRow>
              )}
              {/* 文件夹在前，可点击进入；库登记的空文件夹可删除 */}
              {subdirs.map((d) => (
                <TableRow key={`dir-${d.name}`} className='cursor-pointer' onClick={() => enterDir(d.name)}>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <Folder className='size-4 shrink-0 text-amber-500' />
                      <span className='font-medium'>{d.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className='text-muted-foreground'>文件夹</TableCell>
                  <TableCell className='text-muted-foreground'>—</TableCell>
                  <TableCell className='text-muted-foreground'>—</TableCell>
                  <TableCell className='text-end'>
                    {d.fromDb && (
                      <Button
                        variant='ghost' size='icon' title='删除空文件夹'
                        onClick={(e) => { e.stopPropagation(); void handleDeleteDir(d.name) }}
                      >
                        <Trash2 className='size-4 text-destructive' />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {/* 文件在后 */}
              {files.map(({ f, dir }) => (
                <TableRow key={f.ossId}>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <FileText className='size-4 shrink-0 text-muted-foreground' />
                      <div className='min-w-0'>
                        <div className='truncate'>{f.originalName}</div>
                        {searching && dir && (
                          <div className='text-xs text-muted-foreground'>{OSS_PREFIX}{dir}</div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className='text-muted-foreground'>{typeLabel(f)}</TableCell>
                  <TableCell className='text-muted-foreground'>{formatBytes(f.size)}</TableCell>
                  <TableCell className='text-muted-foreground'>{formatDate(f.createTime)}</TableCell>
                  <TableCell className='text-end'>
                    <div className='flex justify-end gap-1'>
                      <Button variant='ghost' size='icon' title='预览' onClick={() => openPreview(f)}>
                        <Eye className='size-4' />
                      </Button>
                      <Button variant='ghost' size='icon' title='下载' onClick={() => handleDownload(f)}>
                        <Download className='size-4' />
                      </Button>
                      <Button variant='ghost' size='icon' title='删除' onClick={() => handleDelete(f)}>
                        <Trash2 className='size-4 text-destructive' />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className='text-xs text-muted-foreground'>
          {searching
            ? `搜索到 ${files.length} 个文件`
            : `共 ${subdirs.length} 个文件夹、${files.length} 个文件`}
        </p>
      </div>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        cwd={cwd}
        onDone={() => void queryClient.invalidateQueries({ queryKey: ['propertyFeesOss'] })}
      />

      <NewFolderDialog
        open={mkdirOpen}
        onOpenChange={setMkdirOpen}
        cwd={cwd}
        existing={subdirs.map((d) => d.name)}
        onDone={() => void queryClient.invalidateQueries({ queryKey: ['propertyFeeDirs'] })}
      />

      {/* 预览弹窗：图片直接看，PDF 内嵌，其余提示下载 */}
      <Dialog open={!!preview} onOpenChange={(open) => !open && closePreview()}>
        <DialogContent className='max-w-3xl'>
          <DialogHeader>
            <DialogTitle>{preview?.file.originalName}</DialogTitle>
          </DialogHeader>
          {preview?.kind === 'image' && (
            <img src={preview.url} alt={preview.file.originalName} className='max-h-[70vh] w-full rounded-lg object-contain' />
          )}
          {preview?.kind === 'pdf' && (
            <iframe src={preview.url} title={preview.file.originalName} className='h-[70vh] w-full rounded-lg border' />
          )}
          {preview?.kind === 'other' && (
            <p className='py-10 text-center text-sm text-muted-foreground'>
              该类型暂不支持在线预览，请下载后查看
            </p>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}

/** 新建文件夹弹窗：在当前目录下建一级空文件夹（落库登记，上传文件后由对象键自然承接） */
function NewFolderDialog({ open, onOpenChange, cwd, existing, onDone }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cwd: string
  existing: string[]
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)

  const reset = () => { setName(''); setCreating(false) }

  const doCreate = async () => {
    const n = name.trim()
    if (!n) { toast.error('请输入文件夹名称'); return }
    if (n.includes('/') || n.includes('\\')) { toast.error('只能建一级文件夹，名称不能包含 / 或 \\'); return }
    if (existing.includes(n)) { toast.error(`「${n}」已存在`); return }
    setCreating(true)
    try {
      await createPropertyFeeDir(cwd ? `${cwd}/${n}` : n)
      toast.success(`已新建文件夹 ${OSS_PREFIX}${cwd ? cwd + '/' : ''}${n}/`)
      onOpenChange(false)
      reset()
      onDone()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!creating) { onOpenChange(o); if (!o) reset() } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建文件夹</DialogTitle>
        </DialogHeader>
        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-2'>
            <Label>保存位置</Label>
            <p className='rounded-md border bg-muted/40 px-3 py-2 text-sm'>
              {OSS_PREFIX}{cwd ? cwd + '/' : ''}
            </p>
          </div>
          <div className='flex flex-col gap-2'>
            <Label>文件夹名称</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={cwd ? '如水费' : '如 2027'}
              maxLength={60}
              disabled={creating}
              onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) void doCreate() }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => { onOpenChange(false); reset() }} disabled={creating}>
            取消
          </Button>
          <Button onClick={() => void doCreate()} disabled={creating || !name.trim()}>
            {creating ? '创建中…' : '新建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** 上传弹窗：文件传到当前所在文件夹，可另填一级子文件夹（如水费） */
function UploadDialog({ open, onOpenChange, cwd, onDone }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cwd: string
  onDone: () => void
}) {
  const [subdir, setSubdir] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  /** 目标对象目录：物业费/ + 当前路径 + 可选子文件夹 */
  const targetDir = `${OSS_PREFIX}${[cwd, subdir.trim()].filter(Boolean).join('/')}`

  const reset = () => {
    setSubdir('')
    setFiles([])
    setProgress('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const doUpload = async () => {
    if (subdir.trim() && !/^[^/\\]+$/.test(subdir.trim())) {
      toast.error('子文件夹只能填一级目录名，不能包含 / 或 \\')
      return
    }
    if (files.length === 0) {
      toast.error('请先选择要上传的收据文件')
      return
    }
    setUploading(true)
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress(`上传中 ${i + 1}/${files.length}：${files[i].name}`)
        await uploadOss(files[i], targetDir)
      }
      toast.success(`已上传 ${files.length} 个文件到 ${targetDir}/`)
      onOpenChange(false)
      reset()
      onDone()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!uploading) { onOpenChange(o); if (!o) reset() } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>上传收据</DialogTitle>
        </DialogHeader>
        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-2'>
            <Label>保存位置</Label>
            <p className='rounded-md border bg-muted/40 px-3 py-2 text-sm'>
              {targetDir}/
            </p>
          </div>
          <div className='flex flex-col gap-2'>
            <Label>子文件夹（可选）</Label>
            <Input
              value={subdir}
              onChange={(e) => setSubdir(e.target.value)}
              placeholder={cwd ? '如水费' : '建议填年份，如 2026'}
              disabled={uploading}
              maxLength={30}
            />
            <p className='text-xs text-muted-foreground'>
              在当前位置下再建一级文件夹；留空则直接传到当前位置
            </p>
          </div>
          <div className='flex flex-col gap-2'>
            <Label>收据文件（图片 / PDF，可多选）</Label>
            <Input
              ref={fileInputRef}
              type='file'
              accept='image/*,application/pdf'
              multiple
              disabled={uploading}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            {files.length > 0 && (
              <p className='text-xs text-muted-foreground'>
                已选 {files.length} 个文件：
                {files.map((f) => f.name).join('、')}
              </p>
            )}
          </div>
          {progress && <p className='text-sm text-muted-foreground'>{progress}</p>}
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => { onOpenChange(false); reset() }} disabled={uploading}>
            取消
          </Button>
          <Button onClick={() => void doUpload()} disabled={uploading || files.length === 0}>
            {uploading ? '上传中…' : `上传到 ${targetDir}/`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * 解析对象键为 { dir, name }（dir 为前缀内用户目录，不含末尾斜杠）。
 * 后端 storeInternal 的对象键固定为 {dir}/{yyyy-MM-dd}/{uuid}.{suffix}，
 * 末尾两段是系统生成的日期目录与随机文件名，均不属于用户目录语义，剥掉。
 */
function parseKey(f: OssVo): { dir: string; name: string } {
  const segs = (f.fileName ?? '').split('/')
  // 去掉固定前缀段（物业费）
  const inner = segs[0] === '物业费' ? segs.slice(1) : segs
  const name = inner.pop() ?? ''
  inner.pop() // 系统日期段
  return { dir: inner.join('/'), name }
}

function typeLabel(f: OssVo): string {
  const ct = f.contentType ?? ''
  if (ct.startsWith('image/')) return '图片'
  if (ct === 'application/pdf' || (f.fileSuffix ?? '').toLowerCase() === 'pdf') return 'PDF'
  const suffix = (f.fileSuffix ?? '').toUpperCase()
  return suffix || '文件'
}
