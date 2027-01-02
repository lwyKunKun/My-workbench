import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Folder, FileText, ArrowLeft, RefreshCw, Loader2, Search, FlaskConical, Activity } from 'lucide-react'
import { toast } from 'sonner'
import {
  listWiki,
  fetchWikiRaw,
  ingestWiki,
  wikiHealth,
  wikiEval,
  listWikiRoots,
  listWikiRootsAll,
  addWikiRoot,
  updateWikiRoot,
  deleteWikiRoot,
  type FsEntry,
  type WikiRoot,
} from '@/admin/pw-api/life'
import { PageShell } from '@/admin/components/layout/page-shell'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/admin/components/ui/table'

const ROOT_LABEL = 'wiki-kb'

/**
 * 个人 Wiki（编译库）：多 Wiki 根浏览 + 同步到各自绑定的检索空间。
 * 默认只同步知识树（main）；raw 原文为高级操作需二次确认。
 */
export function WikiPage() {
  const [dir, setDir] = useState('')
  const [keyword, setKeyword] = useState('')
  const [rawConfirmOpen, setRawConfirmOpen] = useState(false)
  const [rootManageOpen, setRootManageOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewTitle, setPreviewTitle] = useState('')
  const [previewPath, setPreviewPath] = useState('')
  const [previewContent, setPreviewContent] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const [rootCode, setRootCode] = useState<string>(() => searchParams.get('root') || '')

  const rootsQuery = useQuery({
    queryKey: ['wikiRoots'],
    queryFn: listWikiRoots,
    staleTime: 30_000,
  })
  const roots = rootsQuery.data ?? []
  const activeRoot: WikiRoot | undefined =
    roots.find((r) => r.code === rootCode) ||
    roots.find((r) => r.isDefault) ||
    roots[0]
  const activeCode = activeRoot?.code || rootCode || 'personal'

  // 深链：?root=&path=&file=
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current) return
    const root = searchParams.get('root')
    const path = searchParams.get('path')
    const file = searchParams.get('file')
    if (root == null && path == null && file == null) {
      deepLinkDone.current = true
      return
    }
    if (root) setRootCode(root)
    if (path) setDir(path)
    deepLinkDone.current = true
    if (file) {
      const timer = window.setTimeout(() => {
        const target = (entriesRef.current ?? []).find(
          (e) => !e.dir && e.name === file
        )
        if (target) void openFileRef.current?.(target)
        setSearchParams({}, { replace: true })
      }, 900)
      void timer
    } else {
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 根列表到达后若尚未选中，落到默认根
  useEffect(() => {
    if (!rootCode && activeRoot?.code) setRootCode(activeRoot.code)
  }, [rootCode, activeRoot?.code])

  const { data, isLoading } = useQuery({
    queryKey: ['wikiFiles', activeCode, dir],
    queryFn: () => listWiki(dir, activeCode),
    enabled: Boolean(activeCode),
  })

  const healthQuery = useQuery({
    queryKey: ['wikiHealth', activeCode],
    queryFn: () => wikiHealth(activeCode),
    staleTime: 15_000,
    enabled: Boolean(activeCode),
  })
  const health = healthQuery.data
  const [evalOpen, setEvalOpen] = useState(false)
  const evalMutation = useMutation({
    mutationFn: () => wikiEval(activeCode),
    onSuccess: () => void healthQuery.refetch(),
  })
  const syncInfo = useMemo(
    () => parseSyncRemark(
      health?.syncedAt
        ? `syncedAt=${health.syncedAt};subdir=${health.subdir ?? ''};ingested=${health.ingested ?? ''};skipped=${health.skipped ?? ''};failed=${health.failed ?? ''};removed=${health.removed ?? ''}`
        : undefined
    ),
    [health]
  )

  const onSynced = (res: { ingested: number; skipped: number; failed: number; errors: string[]; removed?: number }, label: string) => {
    if (res.failed > 0) {
      toast.warning(
        `同步完成：新增 ${res.ingested}，跳过 ${res.skipped}，失败 ${res.failed}` +
          (res.errors.length ? `；首个失败：${res.errors[0]}` : '')
      )
    } else {
      toast.success(
        `已同步到检索索引（${label}）：新增 ${res.ingested}，跳过 ${res.skipped}` +
          (res.removed ? `，清理 ${res.removed}` : '')
      )
    }
    void healthQuery.refetch()
    void rootsQuery.refetch()
  }

  const mainSync = useMutation({
    mutationFn: () => ingestWiki('main', activeCode),
    onSuccess: (res) => onSynced(res, '知识树'),
  })
  const rawSync = useMutation({
    mutationFn: () => ingestWiki('raw', activeCode),
    onSuccess: (res) => onSynced(res, 'raw 原文'),
  })

  const entries = useMemo(() => {
    const rows = data ?? []
    const dirs = rows.filter((e) => e.dir).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    const files = rows.filter((e) => !e.dir).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    return [...dirs, ...files]
  }, [data])

  const entriesRef = useRef(entries)
  entriesRef.current = entries

  const filtered = useMemo(() => {
    if (!keyword.trim()) return entries
    const k = keyword.trim().toLowerCase()
    return entries.filter((e) => e.name.toLowerCase().includes(k))
  }, [entries, keyword])

  const crumbs = useMemo(() => {
    const parts = dir ? dir.split('/').filter(Boolean) : []
    const list: { label: string; dir: string }[] = [{ label: ROOT_LABEL, dir: '' }]
    let acc = ''
    for (const p of parts) {
      acc = acc ? `${acc}/${p}` : p
      list.push({ label: p, dir: acc })
    }
    return list
  }, [dir])

  /** 弹窗预览 md/txt，不再新开浏览器标签 */
  const openFile = async (entry: FsEntry) => {
    setPreviewTitle(entry.name)
    setPreviewPath(entry.relPath)
    setPreviewContent('')
    setPreviewOpen(true)
    setPreviewLoading(true)
    try {
      const blob = await fetchWikiRaw(entry.relPath, activeCode)
      const text = await blob.text()
      setPreviewContent(text)
    } catch (e) {
      setPreviewOpen(false)
      toast.error(String(e))
    } finally {
      setPreviewLoading(false)
    }
  }
  const openFileRef = useRef(openFile)
  openFileRef.current = openFile

  return (
    <PageShell
      title='个人 Wiki（编译库）'
      description={
        activeRoot
          ? `真源「${activeRoot.name}」· 检索空间「${activeRoot.spaceName}」· 多根互不混库`
          : 'Obsidian 知识真源：多 Wiki 根各自同步到独立检索空间'
      }
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Select
            value={activeCode}
            onValueChange={(v) => {
              setRootCode(v)
              setDir('')
            }}
          >
            <SelectTrigger className='h-8 w-[160px] text-xs'>
              <SelectValue placeholder='选择 Wiki 根' />
            </SelectTrigger>
            <SelectContent>
              {roots.map((r) => (
                <SelectItem key={r.code} value={r.code}>
                  {r.name}
                  {r.isDefault ? ' · 默认' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant='outline'
            size='sm'
            className='h-8 text-xs'
            onClick={() => setRootManageOpen(true)}
          >
            管理根…
          </Button>
          <div className='relative'>
            <Search className='absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder='搜索当前目录…'
              className='h-8 w-44 pl-8 text-xs'
            />
          </div>
          <Button
            size='sm'
            disabled={mainSync.isPending}
            title='把整个知识树（排除 raw/log/audit/outputs）同步到本根绑定的检索空间'
            onClick={() => mainSync.mutate()}
          >
            {mainSync.isPending ? (
              <Loader2 className='size-4 animate-spin' />
            ) : (
              <RefreshCw className='size-4' />
            )}
            同步到检索索引
          </Button>
          <Button
            variant='outline'
            size='sm'
            disabled={rawSync.isPending}
            title='原文噪声高、默认不参与检索；确需引用原文时使用'
            onClick={() => setRawConfirmOpen(true)}
          >
            同步 raw 原文…
          </Button>
        </div>
      }
    >
      <div className='flex flex-1 flex-col gap-3'>
        {/* 知识健康条：索引规模 + 失败 + 评测入口 */}
        <div className='flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground'>
          <span className='inline-flex items-center gap-1 font-medium text-foreground'>
            <Activity className='size-3.5' />
            知识健康
          </span>
          <span>
            文档 <span className='font-medium text-foreground'>{health?.completedDocs ?? '—'}</span>
          </span>
          <span>
            切片 <span className='font-medium text-foreground'>{health?.totalChunks ?? '—'}</span>
          </span>
          <span>
            失败{' '}
            <span
              className={
                (health?.failedDocs ?? 0) > 0
                  ? 'font-medium text-destructive'
                  : 'font-medium text-foreground'
              }
            >
              {health?.failedDocs ?? '—'}
            </span>
          </span>
          <Button
            variant='outline'
            size='sm'
            className='h-7 px-2 text-xs'
            disabled={evalMutation.isPending}
            title='用固定问题集对「个人 Wiki」检索做回归评测'
            onClick={() => {
              setEvalOpen(true)
              evalMutation.mutate()
            }}
          >
            {evalMutation.isPending ? (
              <Loader2 className='size-3.5 animate-spin' />
            ) : (
              <FlaskConical className='size-3.5' />
            )}
            黄金评测
          </Button>
        </div>

        {/* 同步状态条 */}
        <div className='flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground'>
          {syncInfo ?(
            <>
              <span>
                上次同步：
                <span className='font-medium text-foreground'>{fmtTime(Number(syncInfo.syncedAt) * 1000 || Date.parse(syncInfo.syncedAt))}</span>
              </span>
              <span className='text-muted-foreground/50'>·</span>
              <span>新增 <span className='font-medium text-emerald-600 dark:text-emerald-400'>{syncInfo.ingested}</span></span>
              <span>跳过 <span className='font-medium'>{syncInfo.skipped}</span></span>
              <span>
                失败 <span className={Number(syncInfo.failed) > 0 ? 'font-medium text-destructive' : 'font-medium'}>{syncInfo.failed}</span>
              </span>
              <Badge variant='outline' className='ml-1'>
                范围：{syncInfo.subdir === 'raw' ? 'raw 原文' : syncInfo.subdir === 'main' ? '知识树' : syncInfo.subdir}
              </Badge>
            </>
          ) : (
            <span>尚未同步过。点击右上角「同步到检索索引」后，对话即可检索 Wiki 内容。</span>
          )}
          <span className='ml-auto'>
            {`磁盘为真源 · 索引空间「${activeRoot?.spaceName ?? '—'}」`}
          </span>
        </div>

        <div className='flex items-center gap-1 text-sm text-muted-foreground'>
          {dir && (
            <Button
              variant='ghost' size='icon' className='size-7'
              onClick={() => setDir(crumbs.length >= 2 ? crumbs[crumbs.length - 2].dir : '')}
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
                className={
                  i === crumbs.length - 1
                    ? 'font-medium text-foreground'
                    : 'hover:text-foreground'
                }
                onClick={() => setDir(c.dir)}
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
                <TableHead className='w-28'>类型</TableHead>
                <TableHead className='w-28'>大小</TableHead>
                <TableHead className='w-44'>修改时间</TableHead>
                <TableHead className='w-24 text-end'>操作</TableHead>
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
              {!isLoading && filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className='py-8 text-center text-muted-foreground'>
                    {keyword ? '无匹配项' : '空目录'}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((e) => (
                <TableRow key={e.relPath}>
                  <TableCell>
                    <button
                      type='button'
                      className='flex items-center gap-2 text-start hover:underline'
                      onClick={() => (e.dir ? setDir(e.relPath) : openFile(e))}
                    >
                      {e.dir
                        ? <Folder className='size-4 text-sky-500' />
                        : <FileText className='size-4 text-muted-foreground' />}
                      {e.name}
                    </button>
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {e.dir ? '文件夹' : e.name.toLowerCase().endsWith('.md') ? 'Markdown' : '文件'}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>{e.dir ? '—' : fmtSize(e.size)}</TableCell>
                  <TableCell className='text-muted-foreground'>{fmtTime(e.modifiedAt)}</TableCell>
                  <TableCell className='text-end'>
                    {!e.dir && (
                      <Button variant='ghost' size='sm' onClick={() => openFile(e)} title='弹窗预览'>
                        <FileText className='size-4' />
                        打开
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className='text-xs text-muted-foreground'>
          共 {filtered.length} 项 · 同步按内容哈希幂等（内容不变自动跳过）；摄取状态可在「知识库（检索库）→ 文档」查看
        </p>
      </div>

      {/* 黄金评测结果 */}
      <Dialog open={evalOpen} onOpenChange={setEvalOpen}>
        <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>黄金评测 · 个人 Wiki 检索回归</DialogTitle>
            <DialogDescription>
              固定问题集对「个人 Wiki」空间做混合检索回归；同步或换模型后跑一次，观察命中率变化。
            </DialogDescription>
          </DialogHeader>
          {evalMutation.isPending ? (
            <div className='flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground'>
              <Loader2 className='size-4 animate-spin' />
              正在跑评测…
            </div>
          ) : evalMutation.isError ? (
            <p className='py-6 text-center text-sm text-destructive'>
              评测失败：{String(evalMutation.error)}
            </p>
          ) : evalMutation.data ? (
            <div className='space-y-3'>
              <div className='flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground'>
                <span>
                  命中率{' '}
                  <span className='text-base font-semibold text-foreground'>
                    {Math.round((evalMutation.data.hitRate ?? 0) * 100)}%
                  </span>
                </span>
                <span>
                  {evalMutation.data.hitCount}/{evalMutation.data.caseCount} 通过
                </span>
                <span>
                  平均首命中排名{' '}
                  <span className='font-medium text-foreground'>
                    {evalMutation.data.avgFirstHitRank || '—'}
                  </span>
                </span>
                <span>耗时 {evalMutation.data.costMs}ms</span>
              </div>
              <div className='space-y-2'>
                {evalMutation.data.cases.map((c) => (
                  <div
                    key={c.question}
                    className='rounded-lg border p-2.5 text-xs'
                  >
                    <div className='flex items-center gap-2'>
                      <Badge
                        variant='outline'
                        className={
                          c.hit
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                        }
                      >
                        {c.hit ? `通过 #${c.firstHitRank}` : '未命中'}
                      </Badge>
                      <span className='flex-1 font-medium text-foreground'>
                        {c.question}
                      </span>
                    </div>
                    <p className='mt-1 text-muted-foreground'>
                      期望：{c.expectPaths.join(' / ')}
                      {c.hit && c.hitDoc ? ` · 实际命中：${c.hitDoc}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* md 文件弹窗预览 */}
      <Dialog
        open={previewOpen}
        onOpenChange={(o) => {
          setPreviewOpen(o)
          if (!o) {
            setPreviewContent('')
            setPreviewPath('')
            setPreviewTitle('')
          }
        }}
      >
        <DialogContent className='flex max-h-[85svh] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl'>
          <DialogHeader className='space-y-1 border-b px-6 py-4 text-left'>
            <DialogTitle className='truncate pr-8 text-base'>
              {previewTitle || '文件预览'}
            </DialogTitle>
            <DialogDescription className='truncate font-mono text-[11px]'>
              {activeRoot?.name ? `${activeRoot.name} · ` : ''}
              {previewPath || '—'}
            </DialogDescription>
          </DialogHeader>
          <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
            {previewLoading ? (
              <div className='flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground'>
                <Loader2 className='size-4 animate-spin' />
                加载中…
              </div>
            ) : previewContent ? (
              <MarkdownViewer
                content={previewContent}
                className='text-[14px] leading-7 text-foreground'
              />
            ) : (
              <p className='py-10 text-center text-sm text-muted-foreground'>
                （文件为空）
              </p>
            )}
          </div>
          <div className='flex justify-end gap-2 border-t px-6 py-3'>
            <Button
              type='button'
              variant='outline'
              onClick={() => setPreviewOpen(false)}
            >
              关闭
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <WikiRootsManageDialog
        open={rootManageOpen}
        onOpenChange={setRootManageOpen}
        onChanged={() => void rootsQuery.refetch()}
      />

      <ConfirmDialog
        open={rawConfirmOpen}
        onOpenChange={setRawConfirmOpen}
        title='同步 raw 原文？'
        desc='raw/ 是原始素材，篇幅长、与 wiki 编译页语义重叠，默认不参与检索以避免召回噪声。确需「按原文引用/考证」时再同步，同步后会打上 raw 来源标记。'
        confirmText='仍要同步 raw'
        isLoading={rawSync.isPending}
        handleConfirm={() => {
          setRawConfirmOpen(false)
          rawSync.mutate()
        }}
      />
    </PageShell>
  )
}

/** 解析空间 remark 里的同步摘要（syncedAt=...;subdir=...;ingested=N;skipped=N;failed=N） */
function parseSyncRemark(remark?: string): Record<string, string> | null {
  if (!remark || !remark.includes('syncedAt=')) return null
  const out: Record<string, string> = {}
  for (const part of remark.split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim()
  }
  return out.syncedAt ? out : null
}

function fmtSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function fmtTime(ts: number): string {
  if (!ts || Number.isNaN(ts)) return '—'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}


/** 简易多 Wiki 根管理：新增 / 改路径 / 设默认 / 删除 */
function WikiRootsManageDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onChanged: () => void
}) {
  const allQuery = useQuery({
    queryKey: ['wikiRootsAll'],
    queryFn: listWikiRootsAll,
    enabled: open,
  })
  const [form, setForm] = useState({
    code: '',
    name: '',
    rootPath: '',
    spaceName: '',
  })
  const saveMut = useMutation({
    mutationFn: async () => {
      if (!form.code.trim() || !form.name.trim() || !form.rootPath.trim()) {
        throw new Error('code / 名称 / 路径必填')
      }
      return addWikiRoot({
        code: form.code.trim(),
        name: form.name.trim(),
        rootPath: form.rootPath.trim(),
        spaceName: form.spaceName.trim() || form.name.trim(),
        enabled: '0',
        isDefault: false,
        sortOrder: 10,
      })
    },
    onSuccess: () => {
      toast.success('已新增 Wiki 根')
      setForm({ code: '', name: '', rootPath: '', spaceName: '' })
      void allQuery.refetch()
      onChanged()
    },
    onError: (e: Error) => toast.error(e.message || '新增失败'),
  })
  const patchMut = useMutation({
    mutationFn: (vars: { id: number; data: Partial<WikiRoot> }) =>
      updateWikiRoot(vars.id, vars.data),
    onSuccess: () => {
      toast.success('已更新')
      void allQuery.refetch()
      onChanged()
    },
  })
  const delMut = useMutation({
    mutationFn: (id: number) => deleteWikiRoot(id),
    onSuccess: () => {
      toast.success('已删除')
      void allQuery.refetch()
      onChanged()
    },
  })
  const rows = allQuery.data ?? []
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>管理 Wiki 根</DialogTitle>
          <DialogDescription>
            每个根对应独立磁盘目录与检索空间，互不混库。code 创建后请保持稳定（工具/深链会用到）。
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-3'>
          {rows.map((r) => (
            <div
              key={r.code}
              className='rounded-lg border p-3 text-xs space-y-2'
            >
              <div className='flex flex-wrap items-center gap-2'>
                <span className='font-semibold text-foreground'>{r.name}</span>
                <Badge variant='outline' className='font-mono'>
                  {r.code}
                </Badge>
                {r.isDefault && <Badge>默认</Badge>}
                {r.pathExists === false && (
                  <Badge variant='outline' className='text-destructive'>
                    路径不存在
                  </Badge>
                )}
                <span className='text-muted-foreground'>
                  空间 · {r.spaceName}
                  {r.spaceId != null ? ` (#${r.spaceId})` : '（未创建）'}
                </span>
              </div>
              <Input
                className='h-8 font-mono text-[11px]'
                defaultValue={r.rootPath}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== r.rootPath && r.id != null) {
                    patchMut.mutate({
                      id: r.id,
                      data: { ...r, rootPath: v },
                    })
                  }
                }}
              />
              <div className='flex flex-wrap gap-2'>
                {!r.isDefault && r.id != null && (
                  <Button
                    size='sm'
                    variant='outline'
                    className='h-7 text-xs'
                    onClick={() =>
                      patchMut.mutate({
                        id: r.id!,
                        data: { ...r, isDefault: true },
                      })
                    }
                  >
                    设为默认
                  </Button>
                )}
                {r.id != null && !r.isDefault && (
                  <Button
                    size='sm'
                    variant='ghost'
                    className='h-7 text-xs text-destructive'
                    onClick={() => delMut.mutate(r.id!)}
                  >
                    删除
                  </Button>
                )}
              </div>
            </div>
          ))}

          <div className='rounded-lg border border-dashed p-3 space-y-2'>
            <p className='text-sm font-medium'>新增 Wiki 根</p>
            <div className='grid gap-2 sm:grid-cols-2'>
              <Input
                placeholder='code（如 investing）'
                className='h-8 font-mono text-xs'
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              />
              <Input
                placeholder='显示名（如 投资 Wiki）'
                className='h-8 text-xs'
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              <Input
                placeholder='磁盘路径（~/Documents/...）'
                className='h-8 font-mono text-xs sm:col-span-2'
                value={form.rootPath}
                onChange={(e) =>
                  setForm((f) => ({ ...f, rootPath: e.target.value }))
                }
              />
              <Input
                placeholder='检索空间名（默认=显示名）'
                className='h-8 text-xs sm:col-span-2'
                value={form.spaceName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, spaceName: e.target.value }))
                }
              />
            </div>
            <Button
              size='sm'
              disabled={saveMut.isPending}
              onClick={() => saveMut.mutate()}
            >
              {saveMut.isPending ? '提交中…' : '新增'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
