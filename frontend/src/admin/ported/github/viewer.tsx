import { useEffect, useMemo, useState } from 'react'
import { Link } from '@/admin/compat/router'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { FolderGit2, Loader2, Plus } from 'lucide-react'
import { listGitHubRepos } from '@/admin/pw-api/github-repo'
import type { GitHubRepo } from '@/admin/pw-api/types'
import { splitTags } from '@/admin/pw-lib/tags'
import { ModeSwitch } from '@/admin/components/layout/mode-switch'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'
import { GitHubRepoCard } from './components/github-repo-card'
import { GitHubRepoViewDialog } from './components/github-repo-view-dialog'

const PAGE_SIZE = 20

/**
 * 工作台 GitHub 项目页:双栏卡片 + README 阅读弹窗,支持关键词/语言/标签筛选。
 */
export function GitHubRepoWorkspace() {
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [language, setLanguage] = useState('')
  const [tag, setTag] = useState('')
  const [viewTarget, setViewTarget] = useState<GitHubRepo | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const query = useInfiniteQuery({
    queryKey: ['githubRepos', 'viewer', keyword, language, tag],
    queryFn: ({ pageParam }) =>
      listGitHubRepos({
        pageNum: pageParam,
        pageSize: PAGE_SIZE,
        keyword: keyword || undefined,
        language: language || undefined,
        tag: tag || undefined,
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

  // 筛选选项单独取一页,避免选中筛选后被结果集收窄
  const facetsQuery = useQuery({
    queryKey: ['githubRepos', 'facets'],
    queryFn: () => listGitHubRepos({ pageNum: 1, pageSize: 500 }),
    staleTime: 60_000,
  })

  const facets = useMemo(() => {
    const languages = new Set<string>()
    const tags = new Set<string>()
    for (const item of facetsQuery.data?.rows ?? []) {
      if (item.language?.trim()) languages.add(item.language.trim())
      for (const value of splitTags(item.tags)) tags.add(value)
    }
    return {
      languages: [...languages].sort(),
      tags: [...tags].sort(),
    }
  }, [facetsQuery.data])

  const filtering = Boolean(keyword || language || tag)

  return (
    <div className='flex h-svh min-h-0 flex-col bg-background text-foreground'>
      <div className='flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden'>
        <SidebarTrigger className='text-muted-foreground' />
        <span className='text-sm font-medium'>GitHub 项目</span>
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
          <span className='text-sm font-medium'>GitHub 项目</span>
          <span className='hidden text-xs text-muted-foreground lg:inline'>
            收藏仓库与 README 归档
          </span>
        </div>
        <div className='flex min-w-0 items-center gap-2'>
          <Input
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            placeholder='搜索名称、简介或 README'
            className='h-8 w-56 text-xs'
          />
          <Select
            value={language || 'all'}
            onValueChange={(value) => setLanguage(value === 'all' ? '' : value)}
          >
            <SelectTrigger size='sm' className='h-8 w-32 text-xs'>
              <SelectValue placeholder='语言' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部语言</SelectItem>
              {facets.languages.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={tag || 'all'}
            onValueChange={(value) => setTag(value === 'all' ? '' : value)}
          >
            <SelectTrigger size='sm' className='h-8 w-32 text-xs'>
              <SelectValue placeholder='标签' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部标签</SelectItem>
              {facets.tags.map((value) => (
                <SelectItem key={value} value={value}>
                  #{value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
                <FolderGit2 className='size-5' strokeWidth={1.75} />
              </span>
              <div>
                <p className='text-sm font-medium text-foreground'>
                  {filtering ? '没有匹配的仓库' : '还没有收藏的仓库'}
                </p>
                <p className='mt-1 text-xs text-muted-foreground'>
                  {filtering
                    ? '调整关键词或筛选条件再试试'
                    : '在控制台的「GitHub 项目管理」中收藏第一个仓库'}
                </p>
              </div>
              {!filtering && (
                <Button asChild variant='outline' size='sm'>
                  <Link to='/github'>
                    <Plus className='size-3.5' />
                    去控制台收藏
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className='grid gap-4 md:grid-cols-2'>
              {items.map((item) => (
                <GitHubRepoCard
                  key={item.id}
                  repo={item}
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

      <GitHubRepoViewDialog
        key={viewTarget?.id ?? 'none'}
        repo={viewTarget}
        open={viewTarget !== null}
        onOpenChange={(open) => {
          if (!open) setViewTarget(null)
        }}
      />
    </div>
  )
}
