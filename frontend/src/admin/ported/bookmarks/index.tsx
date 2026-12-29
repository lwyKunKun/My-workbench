import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bookmark as BookmarkIcon,
  ExternalLink,
  Folder,
  Inbox,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  NotebookText,
  Pin,
  Search,
  Tags,
  X,
} from 'lucide-react'
import {
  listBookmarkCategories,
  listBookmarks,
  reportBookmarkOpen,
  type Bookmark,
} from '@/admin/api/bookmark'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { formatShortDate, formatFullTime, SiteIcon } from './shared'

type CatFilter = 'all' | 'pinned' | 'uncategorized' | `cat:${number}`
type SortKey = 'default' | 'mostOpened' | 'recentOpened' | 'recentAdded' | 'title'

/**
 * 前台网页收藏展示页（工作台侧栏「项目与生活 → 网页收藏」，与 GitHub 项目页一致只展示）：
 * 仅提供浏览、分类/搜索筛选；点击卡片查看详情，可从详情打开原网页。
 */
export function BookmarksPage() {
  const queryClient = useQueryClient()
  const [catFilter, setCatFilter] = useState<CatFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('default')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [detail, setDetail] = useState<Bookmark | null>(null)

  const { data: categories = [] } = useQuery({
    queryKey: ['bookmarkCategories'],
    queryFn: listBookmarkCategories,
  })
  const { data: bookmarks = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: listBookmarks,
  })

  const counts = useMemo(() => {
    const perCat = new Map<number, number>()
    let uncategorized = 0
    let pinned = 0
    for (const b of bookmarks) {
      if (b.pinned) pinned++
      if (b.categoryId == null) uncategorized++
      else perCat.set(b.categoryId, (perCat.get(b.categoryId) ?? 0) + 1)
    }
    return { all: bookmarks.length, pinned, uncategorized, perCat }
  }, [bookmarks])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const list = bookmarks.filter((b) => {
      if (catFilter === 'pinned' && !b.pinned) return false
      if (catFilter === 'uncategorized' && b.categoryId != null) return false
      if (catFilter.startsWith('cat:') && b.categoryId !== Number(catFilter.slice(4))) return false
      if (kw) {
        const hay = `${b.title} ${b.translatedTitle} ${b.url} ${b.description} ${b.translatedDescription} ${b.domain} ${b.categoryName ?? ''} ${b.tags.join(' ')}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    const time = (s: string | null) => (s ? Date.parse(s) || 0 : 0)
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'zh-CN')
      if (sortBy === 'mostOpened') {
        return b.openCount - a.openCount || time(b.lastOpenTime) - time(a.lastOpenTime)
      }
      if (sortBy === 'recentOpened') {
        return time(b.lastOpenTime) - time(a.lastOpenTime) || b.openCount - a.openCount
      }
      if (sortBy === 'recentAdded') {
        return time(b.createTime) - time(a.createTime)
      }
      return (
        Number(b.pinned) - Number(a.pinned) ||
        b.openCount - a.openCount ||
        time(b.lastOpenTime) - time(a.lastOpenTime) ||
        time(b.createTime) - time(a.createTime)
      )
    })
  }, [bookmarks, catFilter, keyword, sortBy])

  /** 点击在新标签页打开并静默记录打开次数（只读统计，不改变收藏内容） */
  const handleOpen = (b: Bookmark) => {
    const nowIso = new Date().toISOString()
    queryClient.setQueryData<Bookmark[]>(['bookmarks'], (old) =>
      old?.map((item) =>
        item.id === b.id ? { ...item, openCount: item.openCount + 1, lastOpenTime: nowIso } : item
      )
    )
    reportBookmarkOpen(b.id)
      .then((saved) => {
        queryClient.setQueryData<Bookmark[]>(['bookmarks'], (old) =>
          old?.map((item) => (item.id === saved.id ? saved : item))
        )
      })
      .catch(() => {
        // 统计失败不影响网页打开
      })
  }

  const activeCategoryName =
    catFilter === 'all'
      ? '全部收藏'
      : catFilter === 'pinned'
        ? '置顶常用'
        : catFilter === 'uncategorized'
          ? '未分类'
          : categories.find((c) => `cat:${c.id}` === catFilter)?.name ?? '分类'

  const renderTags = (b: Bookmark) => {
    if (b.tags.length === 0) return null
    const maxShow = 2
    const visible = b.tags.slice(0, maxShow)
    const rest = b.tags.length - visible.length
    return (
      <div className='flex flex-wrap content-center gap-1' title={b.tags.join('、')}>
        {visible.map((t) => (
          <span
            key={t}
            className='inline-flex max-w-full items-center truncate rounded-full border border-border/70 bg-muted/40 px-2 py-0 text-[11px] leading-5 text-muted-foreground'
          >
            {t}
          </span>
        ))}
        {rest > 0 && (
          <span className='inline-flex items-center rounded-full border border-dashed border-border/70 bg-background px-1.5 py-0 text-[11px] leading-5 text-muted-foreground'>
            +{rest}
          </span>
        )}
      </div>
    )
  }

  return (
    <PageShell
      title='网页收藏'
      description={`常用网页汇总浏览（共 ${counts.all} 个网页，点击卡片查看详情）`}
    >
      <div className='flex flex-col gap-4 lg:flex-row lg:items-start'>
        {/* 左侧分类目录（只读筛选） */}
        <aside className='w-full shrink-0 rounded-xl border bg-card p-2 lg:w-56' aria-label='收藏分类筛选'>
          <p className='px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted-foreground'>分类目录</p>
          <div className='space-y-0.5'>
            {(
              [
                { key: 'all', label: '全部收藏', icon: BookmarkIcon, count: counts.all },
                { key: 'pinned', label: '置顶常用', icon: Pin, count: counts.pinned },
                { key: 'uncategorized', label: '未分类', icon: Inbox, count: counts.uncategorized },
              ] as const
            ).map((item) => {
              const Icon = item.icon
              const active = catFilter === item.key
              return (
                <button
                  key={item.key}
                  type='button'
                  onClick={() => setCatFilter(item.key)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${
                    active ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-accent'
                  }`}
                >
                  <Icon className='size-4 shrink-0' />
                  <span className='flex-1 truncate text-left'>{item.label}</span>
                  <span className='text-xs text-muted-foreground'>{item.count}</span>
                </button>
              )
            })}
          </div>

          {categories.length > 0 && (
            <>
              <div className='my-2 border-t' />
              <div className='space-y-0.5'>
                {categories.map((c) => {
                  const key: CatFilter = `cat:${c.id}`
                  const active = catFilter === key
                  return (
                    <button
                      key={c.id}
                      type='button'
                      onClick={() => setCatFilter(key)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${
                        active ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-accent'
                      }`}
                    >
                      <Folder className='size-4 shrink-0' />
                      <span className={`flex-1 truncate text-left ${active ? 'font-medium' : ''}`} title={c.name}>
                        {c.name}
                      </span>
                      <span className='text-xs text-muted-foreground'>
                        {counts.perCat.get(c.id) ?? 0}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </aside>

        {/* 右侧收藏列表 */}
        <div className='min-w-0 flex-1 space-y-4'>
          <div className='space-y-3 rounded-xl border bg-card p-3'>
            <div className='flex flex-wrap items-center gap-2'>
              <div className='relative min-w-52 flex-1'>
                <Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder='搜索标题、网址、备注、标签…'
                  className='pl-8 pr-8'
                  aria-label='搜索网页收藏'
                />
                {keyword && (
                  <button
                    type='button'
                    onClick={() => setKeyword('')}
                    aria-label='清空搜索词'
                    className='absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground'
                  >
                    <X className='size-3.5' />
                  </button>
                )}
              </div>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                <SelectTrigger className='w-32' aria-label='收藏排序方式'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='default'>常用优先</SelectItem>
                  <SelectItem value='mostOpened'>最常打开</SelectItem>
                  <SelectItem value='recentOpened'>最近打开</SelectItem>
                  <SelectItem value='recentAdded'>最近收藏</SelectItem>
                  <SelectItem value='title'>标题排序</SelectItem>
                </SelectContent>
              </Select>
              <div className='flex items-center rounded-lg border p-0.5'>
                <Button
                  type='button'
                  size='sm'
                  variant={view === 'grid' ? 'secondary' : 'ghost'}
                  className='h-7 px-2'
                  onClick={() => setView('grid')}
                  aria-label='网格视图'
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

            <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
              <span>
                当前位置：<span className='font-medium text-foreground'>{activeCategoryName}</span>
                
              </span>
              <span>显示 {filtered.length} 个网页</span>
            </div>
          </div>

          {isLoading ? (
            <div className='flex items-center gap-2 py-16 text-muted-foreground'>
              <Loader2 className='size-4 animate-spin' /> 正在加载收藏夹…
            </div>
          ) : isError ? (
            <div className='flex flex-col items-center gap-3 rounded-xl border border-dashed py-16'>
              <p className='text-sm text-destructive'>
                {error instanceof Error ? error.message : '收藏夹加载失败'}
              </p>
              <Button variant='outline' size='sm' onClick={() => refetch()}>
                重试
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className='flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center'>
              <BookmarkIcon className='size-10 text-muted-foreground/50' />
              {bookmarks.length === 0 ? (
                <>
                  <p className='text-sm font-medium'>还没有收藏的网页</p>
                  <p className='text-xs text-muted-foreground'>
                    收藏添加后会在这里展示，点击卡片可查看详情。
                  </p>
                </>
              ) : (
                <>
                  <p className='text-sm font-medium'>没有符合筛选条件的网页</p>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => {
                      setCatFilter('all')
                      setKeyword('')
                    }}
                  >
                    清空筛选条件
                  </Button>
                </>
              )}
            </div>
          ) : view === 'grid' ? (
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3'>
              {filtered.map((b) => (
                <div
                  key={b.id}
                  role='button'
                  tabIndex={0}
                  onClick={() => setDetail(b)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setDetail(b)
                    }
                  }}
                  className='group relative flex cursor-pointer flex-col gap-2.5 rounded-xl border bg-card p-3.5 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
                >
                  <a
                    href={b.url}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={(e) => {
                      e.stopPropagation()
                      handleOpen(b)
                    }}
                    className='absolute right-2.5 top-2.5 z-10 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground opacity-70 transition hover:bg-accent hover:text-foreground hover:opacity-100'
                    title='在新标签页打开'
                    aria-label={`打开 ${b.title}`}
                  >
                    <ExternalLink className='size-4' />
                  </a>
                  <div className='flex items-start gap-3 pr-8'>
                    <SiteIcon favicon={b.favicon} domain={b.domain} title={b.title} />
                    <div className='min-w-0 flex-1'>
                      <p className='line-clamp-2 text-sm font-semibold leading-snug group-hover:text-primary' title={b.title}>
                        {b.title}
                      </p>
                      <p className='mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground'>
                        <span className='truncate'>{b.domain || b.url}</span>
                        {b.pinned && (
                          <span className='shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary'>
                            置顶
                          </span>
                        )}
                        {b.categoryName && b.categoryId != null && (
                          <button
                            type='button'
                            onClick={(e) => {
                              e.stopPropagation()
                              if (b.categoryId != null) setCatFilter(`cat:${b.categoryId}`)
                            }}
                            className='shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground'
                            title={`查看「${b.categoryName}」分类`}
                          >
                            {b.categoryName}
                          </button>
                        )}
                      </p>
                    </div>
                  </div>

                  {b.translatedTitle && b.translatedTitle !== b.title && (
                    <p className='line-clamp-1 text-xs text-muted-foreground/85' title={b.translatedTitle}>
                      {b.translatedTitle}
                    </p>
                  )}
                  {b.description ? (
                    <p className='line-clamp-2 text-xs leading-relaxed text-muted-foreground' title={b.description}>
                      {b.description}
                    </p>
                  ) : (
                    <p className='line-clamp-1 text-xs leading-relaxed text-muted-foreground' title={b.url}>
                      {b.url}
                    </p>
                  )}
                  {b.translatedDescription && b.translatedDescription !== b.description && (
                    <p className='line-clamp-2 text-xs leading-relaxed text-muted-foreground/85' title={b.translatedDescription}>
                      {b.translatedDescription}
                    </p>
                  )}

                  {renderTags(b)}

                  <div className='mt-auto border-t pt-2 text-[11px] text-muted-foreground'>
                    <span
                      className='whitespace-nowrap'
                      title={`累计打开 ${b.openCount} 次 · 最近打开：${formatFullTime(b.lastOpenTime)}`}
                    >
                      打开 {b.openCount} 次{b.lastOpenTime ? ` · ${formatShortDate(b.lastOpenTime)}` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className='space-y-2'>
              {filtered.map((b) => (
                <div
                  key={b.id}
                  role='button'
                  tabIndex={0}
                  onClick={() => setDetail(b)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setDetail(b)
                    }
                  }}
                  className='flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-left transition hover:border-primary/40 hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
                >
                  <SiteIcon favicon={b.favicon} domain={b.domain} title={b.title} size='sm' />
                  <div className='min-w-52 flex-1'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='truncate font-medium'>{b.title}</span>
                      {b.pinned && (
                        <span className='rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary'>置顶</span>
                      )}
                      {b.categoryName && (
                        <Badge variant='outline' className='font-normal'>
                          {b.categoryName}
                        </Badge>
                      )}
                    </div>
                    <p className='mt-0.5 truncate text-xs text-muted-foreground' title={b.description || b.url}>
                      {b.translatedTitle && b.translatedTitle !== b.title ? `${b.translatedTitle} · ` : ''}
                      {b.description ? `${b.description} · ` : ''}
                      {b.translatedDescription && b.translatedDescription !== b.description ? `${b.translatedDescription} · ` : ''}
                      {b.url}
                    </p>
                  </div>
                  <div className='w-full sm:w-48'>{renderTags(b)}</div>
                  <span
                    className='shrink-0 text-xs text-muted-foreground'
                    title={`最近打开：${formatFullTime(b.lastOpenTime)}`}
                  >
                    打开 {b.openCount} 次
                  </span>
                  <a
                    href={b.url}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={(e) => {
                      e.stopPropagation()
                      handleOpen(b)
                    }}
                    className='inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground'
                    title='在新标签页打开'
                    aria-label={`打开 ${b.title}`}
                  >
                    <ExternalLink className='size-4' />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className='max-h-[90svh] gap-0 overflow-hidden p-0 sm:max-w-md'>
          {detail && (
            <>
              <DialogHeader className='space-y-0 border-b px-5 pb-4 pt-5 text-left'>
                <div className='flex items-start gap-3 pr-6'>
                  <SiteIcon favicon={detail.favicon} domain={detail.domain} title={detail.title} />
                  <div className='min-w-0 flex-1 space-y-1.5'>
                    <DialogTitle className='text-left text-[15px] font-semibold leading-snug tracking-tight'>
                      {detail.title}
                    </DialogTitle>
                    {detail.translatedTitle && detail.translatedTitle !== detail.title ? (
                      <DialogDescription className='text-left text-[13px] leading-relaxed text-muted-foreground'>
                        {detail.translatedTitle}
                      </DialogDescription>
                    ) : (
                      <DialogDescription className='sr-only'>网页收藏详情</DialogDescription>
                    )}
                    <div className='flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-muted-foreground'>
                      <span className='truncate'>{detail.domain || detail.url}</span>
                      {detail.pinned && (
                        <span className='rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary'>置顶</span>
                      )}
                      {detail.categoryName && (
                        <span className='rounded-md border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px]'>
                          {detail.categoryName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </DialogHeader>

              <div className='max-h-[min(60vh,28rem)] space-y-5 overflow-y-auto px-5 py-4 text-sm'>
                <div className='space-y-2'>
                  <p className='flex items-center gap-1.5 text-sm font-semibold text-foreground'>
                    <Link2 className='size-4 shrink-0 text-primary' aria-hidden />
                    网址
                  </p>
                  <a
                    href={detail.url}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={() => handleOpen(detail)}
                    className='break-all text-[13px] font-medium text-primary hover:underline'
                  >
                    {detail.url}
                  </a>
                </div>

                {(detail.description || detail.translatedDescription) && (
                  <div className='space-y-2'>
                    <p className='flex items-center gap-1.5 text-sm font-semibold text-foreground'>
                      <NotebookText className='size-4 shrink-0 text-primary' aria-hidden />
                      备注
                    </p>
                    {detail.description && (
                      <p className='text-[13px] leading-relaxed text-foreground/90'>{detail.description}</p>
                    )}
                    {detail.translatedDescription && detail.translatedDescription !== detail.description && (
                      <p className='text-[13px] leading-relaxed text-muted-foreground'>{detail.translatedDescription}</p>
                    )}
                  </div>
                )}

                {detail.tags.length > 0 && (
                  <div className='space-y-2'>
                    <p className='flex items-center gap-1.5 text-sm font-semibold text-foreground'>
                      <Tags className='size-4 shrink-0 text-primary' aria-hidden />
                      标签
                    </p>
                    <div className='flex flex-wrap gap-1.5'>
                      {detail.tags.map((t) => (
                        <span
                          key={t}
                          className='inline-flex items-center rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] leading-5 text-muted-foreground'
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className='grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-muted/35 px-3.5 py-3 text-xs'>
                  <div>
                    <p className='mb-1 text-[11px] text-muted-foreground'>打开次数</p>
                    <p className='text-sm font-semibold tabular-nums text-foreground'>{detail.openCount} 次</p>
                  </div>
                  <div>
                    <p className='mb-1 text-[11px] text-muted-foreground'>最近打开</p>
                    <p className='text-sm font-medium text-foreground'>
                      {detail.lastOpenTime ? formatFullTime(detail.lastOpenTime) : '尚未打开'}
                    </p>
                  </div>
                  <div>
                    <p className='mb-1 text-[11px] text-muted-foreground'>收藏时间</p>
                    <p className='text-sm font-medium text-foreground'>
                      {detail.createTime ? formatFullTime(detail.createTime) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className='mb-1 text-[11px] text-muted-foreground'>更新时间</p>
                    <p className='text-sm font-medium text-foreground'>
                      {detail.updateTime ? formatFullTime(detail.updateTime) : '—'}
                    </p>
                  </div>
                </div>
              </div>

              <DialogFooter className='border-t bg-muted/15 px-5 py-3 sm:justify-end'>
                <Button asChild className='min-w-28'>
                  <a
                    href={detail.url}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={() => handleOpen(detail)}
                  >
                    <ExternalLink /> 打开网页
                  </a>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
