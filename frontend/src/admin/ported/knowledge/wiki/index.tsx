import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Folder, FileText, ArrowLeft, ExternalLink, RefreshCw, Loader2, Search, FlaskConical, Activity } from 'lucide-react'
import { toast } from 'sonner'
import {
  listWiki,
  fetchWikiRaw,
  ingestWiki,
  wikiHealth,
  wikiEval,
  type FsEntry,
} from '@/admin/pw-api/life'
import { listKbSpaces } from '@/admin/pw-api/kb'
import { PageShell } from '@/admin/components/layout/page-shell'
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
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/admin/components/ui/table'

const ROOT_LABEL = 'wiki-kb'

/**
 * 个人 Wiki（编译库）：浏览 Obsidian Wiki 真源目录 + 同步到检索索引。
 * 默认只同步知识树（main：排除 raw/log/audit/outputs）；raw 原文为高级操作需二次确认。
 * 磁盘是真源，知识库空间「个人 Wiki」只是检索索引。
 */
export function WikiPage() {
  const [dir, setDir] = useState('')
  const [keyword, setKeyword] = useState('')
  const [rawConfirmOpen, setRawConfirmOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()

  // 引用跳转深链：?path=<目录>&file=<文件名> → 定位目录并自动打开文件预览
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current) return
    const path = searchParams.get('path')
    const file = searchParams.get('file')
    if (path == null && file == null) {
      deepLinkDone.current = true
      return
    }
    if (path) setDir(path)
    deepLinkDone.current = true
    if (file) {
      // 等 dir 查询返回后拿到条目再打开（blob 预览需要 relPath 等元数据）
      const timer = window.setTimeout(() => {
        const target = (entriesRef.current ?? []).find(
          (e) => !e.dir && e.name === file
        )
        if (target) void openFileRef.current?.(target)
        setSearchParams({}, { replace: true })
      }, 800)
      void timer
    } else {
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { data, isLoading } = useQuery({
    queryKey: ['wikiFiles', dir],
    queryFn: () => listWiki(dir),
  })

  // 「个人 Wiki」空间的同步摘要（remark: syncedAt=...;subdir=...;ingested=...;skipped=...;failed=...）
  const spacesQuery = useQuery({
    queryKey: ['kbSpacesForWiki'],
    queryFn: () => listKbSpaces({ pageNum: 1, pageSize: 50 }),
    staleTime: 10_000,
  })
  // 知识健康：文档数/切片数/失败数 + 最近同步摘要
  const healthQuery = useQuery({
    queryKey: ['wikiHealth'],
    queryFn: wikiHealth,
    staleTime: 15_000,
  })
  const health = healthQuery.data
  // 黄金评测
  const [evalOpen, setEvalOpen] = useState(false)
  const evalMutation = useMutation({
    mutationFn: wikiEval,
    onSuccess: () => void healthQuery.refetch(),
  })
  const wikiSpace = (spacesQuery.data?.rows ?? []).find((s) => s.name === '个人 Wiki')
  const syncInfo = useMemo(() => parseSyncRemark(wikiSpace?.remark), [wikiSpace?.remark])

  const onSynced = (res: { ingested: number; skipped: number; failed: number; errors: string[] }, label: string) => {
    if (res.failed > 0) {
      toast.warning(
        `同步完成：新增 ${res.ingested}，跳过 ${res.skipped}，失败 ${res.failed}` +
          (res.errors.length ? `；首个失败：${res.errors[0]}` : '')
      )
    } else {
      toast.success(`已同步到检索索引（${label}）：新增 ${res.ingested}，跳过 ${res.skipped}`)
    }
    void spacesQuery.refetch()
    void healthQuery.refetch()
  }

  const mainSync = useMutation({
    mutationFn: () => ingestWiki('main'),
    onSuccess: (res) => onSynced(res, '知识树'),
  })
  const rawSync = useMutation({
    mutationFn: () => ingestWiki('raw'),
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

  const openFile = async (entry: FsEntry) => {
    try {
      const blob = await fetchWikiRaw(entry.relPath)
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      toast.error(String(e))
    }
  }
  const openFileRef = useRef(openFile)
  openFileRef.current = openFile

  return (
    <PageShell
      title='个人 Wiki（编译库）'
      description='Obsidian 知识真源：在这里浏览与整理；同步后可在工作台对话中检索（检索库空间「个人 Wiki」）'
      actions={
        <div className='flex items-center gap-2'>
          <div className='relative'>
            <Search className='absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder='搜索当前目录…'
              className='w-52 pl-8'
            />
          </div>
          <Button
            size='sm'
            disabled={mainSync.isPending}
            title='把整个知识树（排除 raw/log/audit/outputs）同步到检索索引'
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
              if (!evalMutation.data) evalMutation.mutate()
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
            磁盘为真源 · 索引在知识库空间「个人 Wiki」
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
                      <Button variant='ghost' size='sm' onClick={() => openFile(e)} title='新窗口打开'>
                        <ExternalLink className='size-4' />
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
