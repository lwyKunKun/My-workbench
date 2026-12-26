import { useEffect, useMemo, useState } from 'react'
import { Link } from '@/admin/compat/router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Loader2, Network, Plus } from 'lucide-react'
import { listMindMaps } from '@/admin/pw-api/mindmap'
import type { MindMap } from '@/admin/pw-api/types'
import { ModeSwitch } from '@/admin/components/layout/mode-switch'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'
import { MindMapCard } from './components/mind-map-card'
import { MindMapViewDialog } from './components/mind-map-view-dialog'

const PAGE_SIZE = 20

/**
 * 工作台思维导图页:双栏卡片网格 + 高专注度只读查看弹窗。
 */
export function MindMapWorkspace() {
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [viewTarget, setViewTarget] = useState<MindMap | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const query = useInfiniteQuery({
    queryKey: ['mindmaps', 'viewer', keyword],
    queryFn: ({ pageParam }) =>
      listMindMaps({
        pageNum: pageParam,
        pageSize: PAGE_SIZE,
        keyword: keyword || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.rows.length, 0)
      return loaded < lastPage.total ? allPages.length + 1 : undefined
    },
    placeholderData: (prev) => prev,
  })

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.rows) ?? [],
    [query.data]
  )

  return (
    <div className='flex h-svh min-h-0 flex-col bg-background text-foreground'>
      <div className='flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden'>
        <SidebarTrigger className='text-muted-foreground' />
        <span className='text-sm font-medium'>思维导图</span>
        <ThemeSwitch />
        <ModeSwitch target='console' />
      </div>

      <div className='hidden h-14 shrink-0 items-center justify-between gap-4 px-4 md:flex'>
        <div className='flex min-w-0 items-center gap-2'>
          <SidebarTrigger
            variant='outline'
            aria-label='展开或收起侧边栏'
            className='size-8 rounded-lg border-border bg-background text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
          />
          <span className='text-sm font-medium'>思维导图</span>
          <span className='hidden text-xs text-muted-foreground lg:inline'>
            高专注度查看与复习
          </span>
        </div>
        <div className='flex min-w-0 items-center gap-2'>
          <Input
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            placeholder='搜索标题或摘要'
            className='h-8 w-56 text-xs'
          />
          <ThemeSwitch />
          <ModeSwitch target='console' />
        </div>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div className='mx-auto w-full max-w-[1200px] px-4 pt-4 pb-16 sm:px-6'>
          {query.isLoading ? (
            <div className='flex h-64 items-center justify-center'>
              <Loader2 className='size-5 animate-spin text-muted-foreground' />
            </div>
          ) : items.length === 0 ? (
            <div className='flex h-72 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-center'>
              <span className='flex size-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
                <Network className='size-5' strokeWidth={1.75} />
              </span>
              <div>
                <p className='text-sm font-medium text-foreground'>
                  {keyword ? '没有匹配的思维导图' : '还没有思维导图'}
                </p>
                <p className='mt-1 text-xs text-muted-foreground'>
                  {keyword
                    ? '换个关键词再试试'
                    : '在控制台的「思维导图管理」中新建第一张导图'}
                </p>
              </div>
              {!keyword && (
                <Button asChild variant='outline' size='sm'>
                  <Link to='/mindmap'>
                    <Plus className='size-3.5' />
                    去控制台新建
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className='grid gap-4 md:grid-cols-2'>
              {items.map((item) => (
                <MindMapCard
                  key={item.id}
                  map={item}
                  onOpen={setViewTarget}
                />
              ))}
            </div>
          )}

          {query.hasNextPage && (
            <div className='mt-4 flex justify-center'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
                className='h-8 rounded-lg px-4 text-xs'
              >
                {query.isFetchingNextPage ? '加载中…' : '加载更多'}
              </Button>
            </div>
          )}
        </div>
      </div>

      <MindMapViewDialog
        key={viewTarget?.id ?? 'none'}
        map={viewTarget}
        open={viewTarget !== null}
        onOpenChange={(open) => {
          if (!open) setViewTarget(null)
        }}
      />
    </div>
  )
}
