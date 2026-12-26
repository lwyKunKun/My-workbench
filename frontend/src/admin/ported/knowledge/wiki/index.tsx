import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Folder, FileText, ArrowLeft, ExternalLink, Database, Loader2, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  listWiki,
  fetchWikiRaw,
  ingestWiki,
  type FsEntry,
} from '@/admin/pw-api/life'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/admin/components/ui/table'

const ROOT_LABEL = 'wiki-kb'
const SUBDIRS: { key: 'wiki' | 'raw' | 'kb'; label: string; desc: string }[] = [
  { key: 'wiki', label: '编译产物 wiki/', desc: '已整理的概念与方法论页' },
  { key: 'raw', label: '原始 raw/', desc: '采集的原始素材' },
  { key: 'kb', label: '全部 kb/', desc: '整个知识目录' },
]

/**
 * 个人 Wiki：浏览 llmwiki 绑定的知识目录 + 一键把 wiki/raw 入库到固定知识库空间
 * 「个人 Wiki」，之后工作台问答即可检索（RAG）。
 */
export function WikiPage() {
  const [dir, setDir] = useState('')
  const [keyword, setKeyword] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['wikiFiles', dir],
    queryFn: () => listWiki(dir),
  })

  const ingestMutation = useMutation({
    mutationFn: (subdir: 'wiki' | 'raw' | 'kb') => ingestWiki(subdir),
    onSuccess: (res) => {
      if (res.failed > 0) {
        toast.warning(
          `入库完成：成功 ${res.ingested}，跳过 ${res.skipped}，失败 ${res.failed}` +
            (res.errors.length ? `；首个失败：${res.errors[0]}` : '')
        )
      } else {
        toast.success(
          `已入库到知识库空间「个人 Wiki」：成功 ${res.ingested}，跳过 ${res.skipped}`
        )
      }
    },
  })

  const entries = useMemo(() => {
    const rows = data ?? []
    const dirs = rows.filter((e) => e.dir).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    const files = rows.filter((e) => !e.dir).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    return [...dirs, ...files]
  }, [data])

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

  return (
    <PageShell
      title='个人 Wiki'
      description='浏览知识目录；入库后可在工作台问答中直接检索（知识库空间「个人 Wiki」）'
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
          {SUBDIRS.map((s) => (
            <Button
              key={s.key}
              variant='outline'
              size='sm'
              disabled={ingestMutation.isPending}
              title={s.desc}
              onClick={() => ingestMutation.mutate(s.key)}
            >
              {ingestMutation.isPending ? (
                <Loader2 className='size-4 animate-spin' />
              ) : (
                <Database className='size-4' />
              )}
              入库{s.label}
            </Button>
          ))}
        </div>
      }
    >
      <div className='flex flex-1 flex-col gap-3'>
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
          共 {filtered.length} 项 · 入库按内容哈希幂等（同内容只保留一份）；摄取进度可在「知识库 → 文档管理」查看
        </p>
      </div>
    </PageShell>
  )
}

function fmtSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function fmtTime(ts: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
