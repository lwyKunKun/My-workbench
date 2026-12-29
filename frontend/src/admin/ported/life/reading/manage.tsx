import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen, Loader2, Pencil, Plus, Search, Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createBook,
  deleteBook,
  listBooks,
  updateBook,
  updateBookProgress,
  type Book,
  type BookStatus,
} from '@/admin/api/reading'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { Badge } from '@/admin/components/ui/badge'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/admin/components/ui/alert-dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/admin/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/admin/components/ui/table'

type TabKey = 'all' | BookStatus
type SortKey = 'updated' | 'percent' | 'title'

const STATUS_META: Record<BookStatus, { dot: string; badge: 'default' | 'secondary' | 'outline' }> = {
  在读: { dot: 'bg-primary', badge: 'default' },
  想读: { dot: 'bg-muted-foreground/60', badge: 'secondary' },
  已读完: { dot: 'bg-emerald-500', badge: 'outline' },
}

/** 无封面/封面加载失败时的文字封面配色（按书名稳定取色） */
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

/** 阅读书架管理（管理后台）：增删改、进度打卡；工作台 /life/reading 为只读展示 */
export function ReadingManagePage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TabKey>('all')
  const [keyword, setKeyword] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('updated')
  const [pageNum, setPageNum] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [detailId, setDetailId] = useState<number | null>(null)
  const [progressInput, setProgressInput] = useState('0')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Book | null>(null)
  const [deleting, setDeleting] = useState<Book | null>(null)

  const { data: books = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['readingBooks'],
    queryFn: listBooks,
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['readingBooks'] })

  const progressMutation = useMutation({
    mutationFn: (vars: { id: number; currentPage: number }) =>
      updateBookProgress(vars.id, { currentPage: vars.currentPage }),
    onSuccess: (saved) => {
      toast.success(`《${saved.title}》已更新到 ${saved.currentPage} 页（${saved.status}）`)
      setProgressInput(String(saved.currentPage))
      void invalidate()
    },
    onError: (e: Error) => toast.error(e.message || '更新进度失败'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteBook(id),
    onSuccess: () => {
      toast.success('已从书架删除')
      setDeleting(null)
      setDetailId(null)
      void invalidate()
    },
    onError: (e: Error) => toast.error(e.message || '删除失败'),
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

  const totalFiltered = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize))
  const safePageNum = Math.min(pageNum, totalPages)
  const paged = useMemo(() => {
    const start = (safePageNum - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, safePageNum, pageSize])

  const openDetail = (b: Book) => {
    setDetailId(b.id)
    setProgressInput(String(b.currentPage))
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (b: Book) => {
    setDetailId(null)
    setEditing(b)
    setFormOpen(true)
  }

  // 详情弹窗里根据当前输入页码预估保存后的状态
  const predictedStatus = useMemo((): string => {
    if (!detailBook) return ''
    const p = parseInt(progressInput, 10)
    if (Number.isNaN(p) || p < 0) return ''
    if (p === 0) return '想读'
    if (detailBook.totalPage > 0 && p >= detailBook.totalPage) return '已读完'
    return '在读'
  }, [detailBook, progressInput])

  return (
    <PageShell
      title='书架管理'
      description={`管理书架书目与阅读进度（共 ${counts.all} 本）`}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative'>
            <Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => { setKeyword(e.target.value); setPageNum(1) }}
              placeholder='搜索书名 / 作者'
              className='w-44 pl-8 sm:w-56'
              aria-label='搜索书籍'
            />
          </div>
          <Select
            value={sortBy}
            onValueChange={(v) => { setSortBy(v as SortKey); setPageNum(1) }}
          >
            <SelectTrigger className='w-32' aria-label='排序方式'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='updated'>最近更新</SelectItem>
              <SelectItem value='percent'>进度优先</SelectItem>
              <SelectItem value='title'>书名排序</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={openCreate}>
            <Plus /> 新增书籍
          </Button>
        </div>
      }
    >
      <div className='space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <Tabs
            value={tab}
            onValueChange={(v) => { setTab(v as TabKey); setPageNum(1) }}
          >
            <TabsList>
              <TabsTrigger value='all'>全部 <span className='text-xs text-muted-foreground'>{counts.all}</span></TabsTrigger>
              <TabsTrigger value='在读'>在读 <span className='text-xs text-muted-foreground'>{counts.reading}</span></TabsTrigger>
              <TabsTrigger value='想读'>想读 <span className='text-xs text-muted-foreground'>{counts.want}</span></TabsTrigger>
              <TabsTrigger value='已读完'>已读完 <span className='text-xs text-muted-foreground'>{counts.done}</span></TabsTrigger>
            </TabsList>
          </Tabs>
          <span className='text-xs text-muted-foreground'>
            共 {totalFiltered} 本{totalFiltered > 0 ? ` · 第 ${safePageNum}/${totalPages} 页` : ''}
          </span>
        </div>

        <div className='overflow-hidden rounded-xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-16'>封面</TableHead>
                <TableHead className='min-w-48'>书名</TableHead>
                <TableHead className='w-24'>状态</TableHead>
                <TableHead className='min-w-40'>进度</TableHead>
                <TableHead className='min-w-32'>标签</TableHead>
                <TableHead className='w-36'>日期</TableHead>
                <TableHead className='w-44 text-center'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-48 text-center'>
                    <span className='inline-flex items-center gap-2 text-muted-foreground'>
                      <Loader2 className='size-4 animate-spin' /> 正在加载书架…
                    </span>
                  </TableCell>
                </TableRow>
              ) : isError ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-48 text-center'>
                    <div className='flex flex-col items-center gap-3'>
                      <p className='text-sm text-destructive'>
                        {error instanceof Error ? error.message : '书架加载失败'}
                      </p>
                      <Button variant='outline' size='sm' onClick={() => refetch()}>重试</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <div className='flex flex-col items-center gap-3 py-14 text-center'>
                      <BookOpen className='size-10 text-muted-foreground/50' />
                      {books.length === 0 ? (
                        <>
                          <p className='text-sm font-medium'>书架空空如也</p>
                          <p className='text-xs text-muted-foreground'>点击下方按钮添加第一本书</p>
                          <Button size='sm' onClick={openCreate}><Plus /> 新增书籍</Button>
                        </>
                      ) : (
                        <>
                          <p className='text-sm font-medium'>没有符合筛选条件的书籍</p>
                          <Button
                            variant='outline'
                            size='sm'
                            onClick={() => { setTab('all'); setKeyword(''); setPageNum(1) }}
                          >
                            清空筛选条件
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((b) => (
                  <TableRow key={b.id} data-book-id={b.id}>
                    <TableCell>
                      <button
                        type='button'
                        onClick={() => openDetail(b)}
                        className='block overflow-hidden rounded border bg-muted/30 transition hover:ring-2 hover:ring-primary/30'
                        title='查看详情 / 打卡'
                      >
                        <Cover key={b.cover} book={b} className='h-14 w-10' />
                      </button>
                    </TableCell>
                    <TableCell>
                      <button
                        type='button'
                        onClick={() => openDetail(b)}
                        className='max-w-56 text-left hover:text-primary'
                      >
                        <p className='truncate font-medium' title={b.title}>{b.title}</p>
                        <p className='mt-0.5 truncate text-xs text-muted-foreground'>{b.author || '未知作者'}</p>
                      </button>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_META[b.status]?.badge ?? 'secondary'}>{b.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {b.totalPage > 0 ? (
                        <div className='min-w-32 space-y-1'>
                          <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                            <div className='h-full rounded-full bg-primary' style={{ width: `${b.percent}%` }} />
                          </div>
                          <p className='text-[11px] text-muted-foreground'>
                            {b.currentPage}/{b.totalPage} 页 · {b.percent}%
                          </p>
                        </div>
                      ) : (
                        <span className='text-xs text-muted-foreground'>
                          {b.currentPage > 0 ? `第 ${b.currentPage} 页` : '未设总页数'}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {b.tags.length > 0 ? (
                        <div className='flex max-w-[9rem] flex-wrap gap-1' title={b.tags.join('、')}>
                          {b.tags.slice(0, 2).map((t) => (
                            <span
                              key={t}
                              className='inline-flex max-w-full truncate rounded-full border border-border/70 bg-muted/40 px-2 py-0 text-[11px] leading-5 text-muted-foreground'
                            >
                              {t}
                            </span>
                          ))}
                          {b.tags.length > 2 && (
                            <span className='inline-flex rounded-full border border-dashed border-border/70 px-1.5 py-0 text-[11px] leading-5 text-muted-foreground'>
                              +{b.tags.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className='text-xs text-muted-foreground'>—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className='space-y-0.5 text-[11px] text-muted-foreground'>
                        <p>开始 {b.startDate || '—'}</p>
                        <p>读完 {b.endDate || '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell className='text-center'>
                      <div className='inline-flex items-center justify-center gap-0.5'>
                        <Button size='sm' variant='ghost' className='h-8 px-2 text-xs' onClick={() => openDetail(b)}>
                          打卡
                        </Button>
                        <Button size='sm' variant='ghost' className='h-8 px-2 text-xs' onClick={() => openEdit(b)}>
                          编辑
                        </Button>
                        <Button
                          size='sm'
                          variant='ghost'
                          className='h-8 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive'
                          onClick={() => setDeleting(b)}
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

        {totalFiltered > 0 && (
          <ServerPagination
            total={totalFiltered}
            pageNum={safePageNum}
            pageSize={pageSize}
            onPageChange={setPageNum}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPageNum(1)
            }}
          />
        )}
      </div>

      {/* 书详情 + 进度打卡 */}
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
                    <span>开始日期：{detailBook.startDate || '—'}</span>
                    <span className='col-span-2'>读完日期：{detailBook.endDate || '—'}</span>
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
                    <div className='flex flex-wrap items-center gap-2'>
                      <Input
                        type='number'
                        min={0}
                        max={detailBook.totalPage > 0 ? detailBook.totalPage : undefined}
                        value={progressInput}
                        onChange={(e) => setProgressInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const n = parseInt(progressInput, 10)
                            if (!Number.isNaN(n) && n >= 0) {
                              progressMutation.mutate({ id: detailBook.id, currentPage: n })
                            }
                          }
                        }}
                        className='w-28'
                        aria-label='当前页码'
                      />
                      <span className='text-xs text-muted-foreground'>
                        / {detailBook.totalPage > 0 ? `${detailBook.totalPage} 页` : '页'}
                      </span>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                      <Button
                        type='button' size='sm' variant='outline'
                        onClick={() => {
                          const cur = parseInt(progressInput, 10) || 0
                          setProgressInput(String(Math.max(0, cur + 10)))
                        }}
                      >+10 页</Button>
                      <Button
                        type='button' size='sm' variant='outline'
                        onClick={() => {
                          const cur = parseInt(progressInput, 10) || 0
                          setProgressInput(String(Math.max(0, cur + 20)))
                        }}
                      >+20 页</Button>
                      {detailBook.totalPage > 0 && (
                        <Button
                          type='button' size='sm' variant='outline'
                          onClick={() => setProgressInput(String(detailBook.totalPage))}
                        >读满</Button>
                      )}
                      <Button
                        type='button' size='sm' className='ml-auto'
                        disabled={progressMutation.isPending}
                        onClick={() => {
                          const n = parseInt(progressInput, 10)
                          if (Number.isNaN(n) || n < 0) { toast.error('请输入有效的页码'); return }
                          if (detailBook.totalPage > 0 && n > detailBook.totalPage) {
                            toast.error(`页码不能超过总页数 ${detailBook.totalPage}`)
                            return
                          }
                          progressMutation.mutate({ id: detailBook.id, currentPage: n })
                        }}
                      >
                        {progressMutation.isPending && <Loader2 className='animate-spin' />}
                        保存进度
                      </Button>
                    </div>
                    {predictedStatus && (
                      <p className='text-[11px] text-muted-foreground'>
                        保存后自动状态：<span className='font-medium text-foreground'>{predictedStatus}</span>
                        （页码为 0 记为想读，读满记为已读完）
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <DialogFooter className='flex-row justify-between sm:justify-between'>
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  onClick={() => setDeleting(detailBook)}
                >
                  <Trash2 /> 删除书籍
                </Button>
                <div className='flex gap-2'>
                  <Button type='button' variant='outline' onClick={() => setDetailId(null)}>关闭</Button>
                  <Button type='button' onClick={() => openEdit(detailBook)}>
                    <Pencil /> 编辑资料
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {formOpen && (
        <BookFormDialog
          key={editing ? `edit-${editing.id}-${editing.updateTime}` : 'create'}
          open={formOpen}
          initial={editing}
          onOpenChange={setFormOpen}
          onSaved={() => { setFormOpen(false); void invalidate() }}
        />
      )}

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除《{deleting?.title}》？</AlertDialogTitle>
            <AlertDialogDescription>
              只会从书架数据库中移除这条记录，不会删除或修改 Obsidian 里的原文件。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>取消</AlertDialogCancel>
            <AlertDialogAction
              className='bg-destructive text-white hover:bg-destructive/90'
              disabled={deleteMutation.isPending}
              onClick={(e) => {
                e.preventDefault()
                if (deleting) deleteMutation.mutate(deleting.id)
              }}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}


function BookFormDialog({ open, initial, onOpenChange, onSaved }: {
  open: boolean
  initial: Book | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [author, setAuthor] = useState(initial?.author ?? '')
  const [status, setStatus] = useState<BookStatus>(initial?.status ?? '想读')
  const [totalPage, setTotalPage] = useState(String(initial?.totalPage ?? 0))
  const [currentPage, setCurrentPage] = useState(String(initial?.currentPage ?? 0))
  const [cover, setCover] = useState(initial?.cover ?? '')
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '')
  const [startDate, setStartDate] = useState(initial?.startDate ?? '')
  const [endDate, setEndDate] = useState(initial?.endDate ?? '')
  const [coverErr, setCoverErr] = useState(false)

  const saveMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createBook>[0]) =>
      initial ? updateBook(initial.id, payload) : createBook(payload),
    onSuccess: (saved) => {
      toast.success(initial ? `《${saved.title}》已保存` : `《${saved.title}》已加入书架`)
      onSaved()
    },
    onError: (e: Error) => toast.error(e.message || '保存失败'),
  })

  const submit = () => {
    const t = title.trim()
    if (!t) { toast.error('请填写书名'); return }
    const tp = parseInt(totalPage || '0', 10)
    const cp = parseInt(currentPage || '0', 10)
    if (Number.isNaN(tp) || tp < 0) { toast.error('总页数不能为负数'); return }
    if (Number.isNaN(cp) || cp < 0) { toast.error('当前页码不能为负数'); return }
    if (tp > 0 && cp > tp) { toast.error(`当前页码不能超过总页数 ${tp}`); return }
    saveMutation.mutate({
      title: t,
      author: author.trim(),
      status,
      totalPage: tp,
      currentPage: cp,
      cover: cover.trim(),
      tags: tags.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{initial ? '编辑书籍资料' : '新增书籍'}</DialogTitle>
          <DialogDescription>
            数据保存在云端数据库；选择「已读完」会自动补读完日期，非「已读完」不保留读完日期。
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-4'>
          <div className='grid gap-4 sm:grid-cols-[1fr_120px]'>
            <div className='space-y-1.5'>
              <Label htmlFor='book-title'>书名 *</Label>
              <Input id='book-title' value={title} onChange={(e) => setTitle(e.target.value)} placeholder='请输入书名' />
            </div>
            <div className='space-y-1.5'>
              <Label>状态</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as BookStatus)}>
                <SelectTrigger aria-label='书籍状态'><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value='想读'>想读</SelectItem>
                  <SelectItem value='在读'>在读</SelectItem>
                  <SelectItem value='已读完'>已读完</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className='grid grid-cols-3 gap-3'>
            <div className='space-y-1.5'>
              <Label htmlFor='book-author'>作者</Label>
              <Input id='book-author' value={author} onChange={(e) => setAuthor(e.target.value)} placeholder='作者' />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='book-total'>总页数</Label>
              <Input id='book-total' type='number' min={0} value={totalPage} onChange={(e) => setTotalPage(e.target.value)} />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='book-current'>当前页码</Label>
              <Input id='book-current' type='number' min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} />
            </div>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='book-cover'>封面图片链接</Label>
            <div className='flex items-start gap-3'>
              <Input
                id='book-cover'
                value={cover}
                onChange={(e) => { setCover(e.target.value); setCoverErr(false) }}
                placeholder='https://...（留空则使用文字封面）'
                className='flex-1'
              />
              {cover.trim() && (
                <img
                  src={cover.trim()}
                  alt='封面预览'
                  referrerPolicy='no-referrer'
                  onError={() => setCoverErr(true)}
                  onLoad={() => setCoverErr(false)}
                  className='h-16 w-12 rounded border object-cover'
                />
              )}
            </div>
            {coverErr && <p className='text-xs text-destructive'>封面图片加载失败，保存后会自动回退为文字封面</p>}
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='book-tags'>标签</Label>
            <Input
              id='book-tags'
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder='多个标签用逗号分隔，如：投资, 传记'
            />
          </div>

          <div className='grid grid-cols-2 gap-3'>
            <div className='space-y-1.5'>
              <Label htmlFor='book-start'>开始日期</Label>
              <Input id='book-start' type='date' value={startDate ?? ''} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='book-end'>读完日期</Label>
              <Input id='book-end' type='date' value={endDate ?? ''} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>取消</Button>
          <Button type='button' disabled={saveMutation.isPending} onClick={submit}>
            {saveMutation.isPending && <Loader2 className='animate-spin' />}
            {initial ? '保存修改' : '加入书架'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
