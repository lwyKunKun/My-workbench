import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Folder, FileText, ArrowLeft, ExternalLink, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  listPropertyFees,
  fetchPropertyFeeRaw,
  type FsEntry,
} from '@/admin/pw-api/life'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/admin/components/ui/table'
import { formatBytes } from '@/admin/pw-lib/format'

const ROOT_LABEL = '物业费'

/** 物业费档案：浏览 wuyefei 绑定的发票目录（真源仍是磁盘，admin 只做浏览/预览/下载） */
export function PropertyFeesPage() {
  const [dir, setDir] = useState('')
  const [keyword, setKeyword] = useState('')
  const { data, isLoading } = useQuery({
    queryKey: ['propertyFees', dir],
    queryFn: () => listPropertyFees(dir),
  })

  const entries = useMemo(() => {
    const rows = data ?? []
    const dirs = rows.filter((e) => e.dir)
    const files = rows.filter((e) => !e.dir)
    // 目录在前，各自按名称排序；目录优先给「进入」语义
    const cmp = (a: FsEntry, b: FsEntry) => a.name.localeCompare(b.name, 'zh-CN')
    dirs.sort(cmp)
    files.sort(cmp)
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

  const openFile = useCallback(
    async (entry: FsEntry) => {
      try {
        const blob = await fetchPropertyFeeRaw(entry.relPath)
        const url = URL.createObjectURL(blob)
        window.open(url, '_blank')
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } catch (e) {
        toast.error(String(e))
      }
    },
    []
  )

  // 关键词变化不改变目录层级
  useEffect(() => { /* keyword 仅过滤当前层 */ }, [keyword])

  return (
    <PageShell
      title='物业费档案'
      description='发票收票、登记与归档（真源：桌面「物业费」目录）'
      actions={
        <div className='relative'>
          <Search className='absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder='搜索当前目录…'
            className='w-56 pl-8'
          />
        </div>
      }
    >
      <div className='flex flex-1 flex-col gap-3'>
        {/* 面包屑 */}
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
                        ? <Folder className='size-4 text-amber-500' />
                        : <FileText className='size-4 text-muted-foreground' />}
                      {e.name}
                    </button>
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {e.dir ? '文件夹' : extLabel(e.name)}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {e.dir ? '—' : formatBytes(e.size)}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {formatMtime(e.modifiedAt)}
                  </TableCell>
                  <TableCell className='text-end'>
                    {!e.dir && (
                      <Button
                        variant='ghost' size='sm'
                        onClick={() => openFile(e)}
                        title='新窗口预览 / 下载'
                      >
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
          共 {filtered.length} 项 · 归档/上传仍在场景或本机目录操作（此页只读浏览）
        </p>
      </div>
    </PageShell>
  )
}

function extLabel(name: string): string {
  const i = name.lastIndexOf('.')
  if (i < 0) return '文件'
  const ext = name.slice(i + 1).toUpperCase()
  return ext === 'PDF' ? 'PDF' : ext === 'MD' ? 'Markdown' : ext
}

function formatMtime(ts: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
