import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, LayoutGrid, List, Loader2, Search } from 'lucide-react'
import { listBooks, type Book, type BookStatus } from '@/admin/api/reading'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/admin/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'

type TabKey = 'all' | BookStatus
type SortKey = 'updated' | 'percent' | 'title'

const STATUS_META: Record<BookStatus, { dot: string; badge: 'default' | 'secondary' | 'outline' }> = {
  在读: { dot: 'bg-primary', badge: 'default' },
  想读: { dot: 'bg-muted-foreground/60', badge: 'secondary' },
  已读完: { dot: 'bg-emerald-500', badge: 'outline' },
}

const COVER_PALETTES = [
  'from-amber-100 to-orange-200 text-amber-950',
  'from-sky-100 to-indigo-200 text-indigo-950',
  'from-emerald-100 to-teal-200 text-emerald-950',
  'from-rose-100 to-pink-200 text-rose-950',
  'from-violet-100 to-purple-200 text-violet-950',
  'from-stone-200 to-neutral-300 text-stone-900',
]

function hashText(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function Cover({ book, className }: { book: Book; className?: string }) {
  const [failed, setFailed] = useState(false)
  const palette = COVER_PALETTES[hashText(book.title) % COVER_PALETTES.length]
  if (!book.cover || failed) {
    return (
      <div className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br ${palette} p-3.5 ${className ?? ''}`}>
        <div className='pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-black/10' />
        <BookOpen className='size-4 opacity-60' />
        <p className='line-clamp-4 text-sm font-bold leading-snug tracking-wide'>{book.title}</p>
        <p className='truncate text-[11px] opacity-75'>{book.author || '佚名'}</p>
      </div>
    )
  }
  return (
    <img
      src={book.cover}
      alt={book.title}
      referrerPolicy='no-referrer'
      loading='lazy'
      onError={() => setFailed(true)}
      className={`object-cover ${className ?? ''}`}
    />
  )
}

function StatusPill({ status }: { status: BookStatus }) {
  return (
    <span className='inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm backdrop-blur'>
      <span className={`size-1.5 rounded-full ${STATUS_META[status]?.dot ?? 'bg-muted-foreground'}`} />
      {status}
    </span>
  )
}

/**
 * 工作台阅读书架（只读展示）：
 * 浏览、筛选、查看详情；新增 / 编辑 / 删除 / 进度打卡均在管理后台「书架管理」。
 */
export function ReadingPage() {
  const [tab, setTab] = useState<TabKey>('all')
  const [keyword, setKeyword] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('updated')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [detailId, setDetailId] = useState<number | null>(null)

  const { data: books = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['readingBooks'],
    queryFn: listBooks,
  })

  const detailBook = useMemo(
    () => books.find((b) => b.id === detailId) ?? null,
    [books, detailId]
  )

  const counts = useMemo(() => ({
    all: books.length,
    reading: books.filter((b) => b.status === '在读').length,
    want: books.filter((b) => b.status === '想读').length,
    done: books.filter((b) => b.status === '已读完').length,
  }), [books])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const list = books.filter((b) => {
      if (tab !== 'all' && b.status !== tab) return false
      if (kw && !b.title.toLowerCase().includes(kw) && !b.author.toLowerCase().includes(kw)) return false
      return true
    })
    if (sortBy === 'percent') return [...list].sort((a, b) => b.percent - a.percent || b.currentPage - a.currentPage)
    if (sortBy === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
    return list
  }, [books, tab, keyword, sortBy])

  return (
    <PageShell
      title='阅读'
      description={`我的书架（只读浏览 · 共 ${counts.all} 本，点击封面查看详情）`}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative'>
            <Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder='搜索书名 / 作者'
              className='w-44 pl-8 sm:w-56'
              aria-label='搜索书籍'
            />
          </div>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
            <SelectTrigger className='w-32' aria-label='排序方式'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='updated'>最近更新</SelectItem>
              <SelectItem value='percent'>进度优先</SelectItem>
              <SelectItem value='title'>书名排序</SelectItem>
            </SelectContent>
          </Select>
        </div>
      }
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
          <TabsList>
            <TabsTrigger value='all'>全部 <span className='text-xs text-muted-foreground'>{counts.all}</span></TabsTrigger>
            <TabsTrigger value='在读'>在读 <span className='text-xs text-muted-foreground'>{counts.reading}</span></TabsTrigger>
            <TabsTrigger value='想读'>想读 <span className='text-xs text-muted-foreground'>{counts.want}</span></TabsTrigger>
            <TabsTrigger value='已读完'>已读完 <span className='text-xs text-muted-foreground'>{counts.done}</span></TabsTrigger>
          </TabsList>
        </Tabs>
        <div className='flex items-center rounded-lg border p-0.5'>
          <Button
            type='button'
            size='sm'
            variant={view === 'grid' ? 'secondary' : 'ghost'}
            className='h-7 px-2'
            onClick={() => setView('grid')}
            aria-label='封面网格视图'
          >
            <LayoutGrid className='size-4' />
          </Button>
          <Button
            type='button'
            size='sm'
            variant={view === 'list' ? 'secondary' : 'ghost'}
            className='h-7 px-2'
            onClick={() => setView('list')}
            aria-label='列表视图'
          >
            <List className='size-4' />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className='flex items-center gap-2 py-16 text-muted-foreground'>
          <Loader2 className='size-4 animate-spin' /> 正在加载书架…
        </div>
      ) : isError ? (
        <div className='flex flex-col items-center gap-3 rounded-xl border border-dashed py-16'>
          <p className='text-sm text-destructive'>{error instanceof Error ? error.message : '书架加载失败'}</p>
          <Button variant='outline' size='sm' onClick={() => refetch()}>重试</Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className='flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center'>
          <BookOpen className='size-10 text-muted-foreground/50' />
          {books.length === 0 ? (
            <>
              <p className='text-sm font-medium'>书架空空如也</p>
              <p className='text-xs text-muted-foreground'>
                请在管理后台「书架管理」中添加书籍，这里只做浏览展示。
              </p>
            </>
          ) : (
            <>
              <p className='text-sm font-medium'>没有符合筛选条件的书籍</p>
              <Button
                variant='outline'
                size='sm'
                onClick={() => { setTab('all'); setKeyword('') }}
              >
                清空筛选条件
              </Button>
            </>
          )}
        </div>
      ) : view === 'grid' ? (
        <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'>
          {filtered.map((b) => (
            <button
              key={b.id}
              type='button'
              onClick={() => setDetailId(b.id)}
              className='group flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
            >
              <div className='relative aspect-[3/4] w-full overflow-hidden bg-muted/40'>
                <Cover key={b.cover} book={b} className='size-full' />
                <div className='absolute left-2 top-2'><StatusPill status={b.status} /></div>
              </div>
              <div className='flex flex-1 flex-col gap-1 p-3'>
                <p className='line-clamp-2 text-sm font-semibold leading-snug' title={b.title}>{b.title}</p>
                <p className='truncate text-xs text-muted-foreground'>{b.author || '未知作者'}</p>
                <div className='mt-auto pt-2'>
                  {b.totalPage > 0 ? (
                    <>
                      <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                        <div className='h-full rounded-full bg-primary transition-all' style={{ width: `${b.percent}%` }} />
                      </div>
                      <p className='mt-1.5 flex justify-between text-[11px] text-muted-foreground'>
                        <span>{b.currentPage}/{b.totalPage} 页</span>
                        <span>{b.percent}%</span>
                      </p>
                    </>
                  ) : (
                    <p className='text-[11px] text-muted-foreground'>
                      {b.status === '已读完' && b.endDate ? `读完于 ${b.endDate}` : '未设置总页数'}
                    </p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className='space-y-2'>
          {filtered.map((b) => (
            <button
              key={b.id}
              type='button'
              onClick={() => setDetailId(b.id)}
              className='flex w-full cursor-pointer items-center gap-4 rounded-lg border bg-card p-3 text-left transition hover:border-primary/40 hover:bg-accent/20'
            >
              <Cover key={b.cover} book={b} className='h-20 w-14 shrink-0 rounded' />
              <div className='min-w-0 flex-1'>
                <div className='flex items-center gap-2'>
                  <p className='truncate font-medium'>{b.title}</p>
                  <Badge variant={STATUS_META[b.status]?.badge ?? 'secondary'}>{b.status}</Badge>
                </div>
                <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                  {b.author || '未知作者'}
                  {b.tags.length > 0 && ` · ${b.tags.join(' / ')}`}
                </p>
                {b.totalPage > 0 && (
                  <div className='mt-2 flex max-w-xs items-center gap-2'>
                    <div className='h-1.5 flex-1 overflow-hidden rounded-full bg-muted'>
                      <div className='h-full rounded-full bg-primary' style={{ width: `${b.percent}%` }} />
                    </div>
                    <span className='text-[11px] text-muted-foreground'>
                      {b.currentPage}/{b.totalPage} · {b.percent}%
                    </span>
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* 只读详情 */}
      <Dialog open={!!detailBook} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-2xl'>
          {detailBook && (
            <>
              <DialogHeader>
                <DialogTitle>{detailBook.title}</DialogTitle>
                <DialogDescription>{detailBook.author || '未知作者'}</DialogDescription>
              </DialogHeader>
              <div className='grid gap-5 sm:grid-cols-[140px_1fr]'>
                <div className='mx-auto w-36 sm:w-full'>
                  <Cover key={detailBook.cover} book={detailBook} className='aspect-[3/4] w-full rounded-lg shadow-md' />
                </div>
                <div className='space-y-4'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <Badge variant={STATUS_META[detailBook.status]?.badge ?? 'secondary'}>{detailBook.status}</Badge>
                    {detailBook.tags.map((t) => (
                      <Badge key={t} variant='outline'>{t}</Badge>
                    ))}
                  </div>
                  <div className='grid grid-cols-2 gap-y-1 text-xs text-muted-foreground'>
                    <span>总页数：{detailBook.totalPage > 0 ? `${detailBook.totalPage} 页` : '未设置'}</span>
                    <span>当前进度：{detailBook.totalPage > 0 ? `${detailBook.currentPage} / ${detailBook.totalPage}（${detailBook.percent}%）` : `${detailBook.currentPage} 页`}</span>
                    <span>开始日期：{detailBook.startDate || '—'}</span>
                    <span>读完日期：{detailBook.endDate || '—'}</span>
                  </div>

                  <div className='space-y-3 rounded-lg border bg-muted/20 p-4'>
                    <div className='flex items-center justify-between text-sm font-medium'>
                      <span>阅读进度</span>
                      <span className='text-primary'>{detailBook.percent}%</span>
                    </div>
                    <div className='h-2 w-full overflow-hidden rounded-full bg-muted'>
                      <div
                        className='h-full rounded-full bg-primary transition-all'
                        style={{ width: `${detailBook.percent}%` }}
                      />
                    </div>
                    <p className='text-[11px] text-muted-foreground'>
                      工作台仅支持浏览。新增、改进度、删改书目请到管理后台「书架管理」。
                    </p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type='button' variant='outline' onClick={() => setDetailId(null)}>关闭</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
