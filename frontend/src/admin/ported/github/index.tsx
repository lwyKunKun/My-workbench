import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BellRing,
  CloudDownload,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag as TagIcon,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteGitHubRepos,
  listGitHubRepos,
  refreshGitHubRepo,
  resyncGitHubRepo,
} from '@/admin/pw-api/github-repo'
import { updateGitHubRepoWatch } from '@/admin/pw-api/github-watch'
import type { GitHubRepo } from '@/admin/pw-api/types'
import { formatRepoTime } from '@/admin/ported/github/lib'
import { ragStatusMeta } from '@/admin/pw-lib/rag-status'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Switch } from '@/admin/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'
import { GitHubRepoDialog } from './components/github-repo-dialog'
import { GitHubWatchDialog } from './components/github-watch-dialog'

function normalizeWatchEvents(value?: string): string {
  const s = new Set(
    (value ?? 'commit,release')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
  )
  const hasCommit = s.has('commit')
  const hasRelease = s.has('release')
  if (hasCommit && hasRelease) return 'commit,release'
  if (hasRelease) return 'release'
  if (hasCommit) return 'commit'
  return 'commit,release'
}

export function GitHubRepoManagement({
  initialEditId,
}: {
  /** 工作台「去控制台编辑」带入的仓库 id */
  initialEditId?: number
}) {
  const queryClient = useQueryClient()
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [pagination, setPagination] = useState({ pageNum: 1, pageSize: 10 })
  const [dialogOpen, setDialogOpen] = useState(initialEditId != null)
  const [editId, setEditId] = useState<number | null>(initialEditId ?? null)
  const [deleteTarget, setDeleteTarget] = useState<GitHubRepo | null>(null)
  const [watchDialogOpen, setWatchDialogOpen] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['githubRepos', pagination, keyword],
    queryFn: () =>
      listGitHubRepos({ ...pagination, keyword: keyword || undefined }),
    placeholderData: (prev) => prev,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      const syncing = rows.some(
        (row) =>
          row.syncRag === '1' &&
          (row.ragStatus === 'pending' || row.ragStatus === 'processing')
      )
      return syncing ? 3000 : false
    },
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['githubRepos'] })
    void queryClient.invalidateQueries({ queryKey: ['githubRepo'] })
    void queryClient.invalidateQueries({ queryKey: ['githubWatchOverview'] })
  }

  const openCreate = () => {
    setEditId(null)
    setDialogOpen(true)
  }

  const openEdit = (id?: number) => {
    if (id == null) return
    setEditId(id)
    setDialogOpen(true)
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteGitHubRepos(id),
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidate()
    },
  })

  const refreshMutation = useMutation({
    mutationFn: (id: number) => refreshGitHubRepo(id),
    onSuccess: () => {
      toast.success('已刷新远端信息')
      invalidate()
    },
  })

  const resyncMutation = useMutation({
    mutationFn: (id: number) => resyncGitHubRepo(id),
    onSuccess: () => {
      toast.success('已重新提交入库同步')
      invalidate()
    },
  })

  const repoWatchMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number
      data: { watchEnabled?: boolean; watchEvents?: string }
    }) => updateGitHubRepoWatch(id, data),
    onSuccess: (updated) => {
      toast.success(
        updated.watchEnabled === '0' ? '已暂停该仓库更新推送' : '已更新该仓库订阅设置'
      )
      invalidate()
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : '更新订阅设置失败'),
  })

  const handleSearch = () => {
    setKeyword(keywordInput.trim())
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  const resetSearch = () => {
    setKeywordInput('')
    setKeyword('')
    setPagination((p) => ({ ...p, pageNum: 1 }))
  }

  return (
    <PageShell
      title='GitHub 项目管理'
      description='收藏仓库、拉取 README 存档,并按单条粒度同步到知识库 RAG 索引'
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='outline' onClick={() => setWatchDialogOpen(true)}>
            <BellRing />
            更新监控
          </Button>
          <Button onClick={openCreate}>
            <Plus />
            收藏仓库
          </Button>
        </div>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='名称、简介或 README 正文'
          className='w-64'
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Button onClick={handleSearch}>
          <Search />
          搜索
        </Button>
        <Button variant='outline' onClick={resetSearch}>
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='rounded-xl border border-border bg-card'>
        <Table className='table-fixed min-w-[1088px]'>
          <TableHeader>
            <TableRow>
              <TableHead>仓库</TableHead>
              <TableHead className='w-36'>语言 / Star</TableHead>
              <TableHead className='w-24'>标签</TableHead>
              <TableHead className='w-60'>更新订阅</TableHead>
              <TableHead className='w-28'>RAG 状态</TableHead>
              <TableHead className='w-52'>更新时间</TableHead>
              <TableHead className='w-44 text-right'>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className='h-32 text-center'>
                  加载中...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className='h-32 text-center text-muted-foreground'
                >
                  还没有收藏的 GitHub 仓库
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const tags = splitTags(row.tags)
                const rag = ragStatusMeta(row)
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className='flex min-w-0 items-center gap-1.5'>
                        <button
                          type='button'
                          className='truncate text-left font-medium text-foreground hover:underline'
                          onClick={() => openEdit(row.id)}
                        >
                          {row.title}
                        </button>
                        {row.repoUrl && (
                          <a
                            href={row.repoUrl}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='shrink-0 text-muted-foreground transition-colors hover:text-foreground'
                            aria-label='打开 GitHub 原仓库'
                          >
                            <ExternalLink className='size-3.5' strokeWidth={1.75} />
                          </a>
                        )}
                      </div>
                      {row.description && (
                        <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                          {row.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className='flex flex-wrap items-center gap-1.5'>
                        <Badge
                          variant='outline'
                          className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                        >
                          {row.language || '未知语言'}
                        </Badge>
                        <span className='font-mono text-[11px] text-muted-foreground'>
                          ★ {row.stars ?? 0}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {tags.length === 0 ? (
                        <span className='text-xs text-muted-foreground'>-</span>
                      ) : (
                        <div className='flex flex-wrap items-center gap-1'>
                          {tags.slice(0, 2).map((tag) => (
                            <Badge
                              key={tag}
                              variant='outline'
                              className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                            >
                              #{tag}
                            </Badge>
                          ))}
                          {tags.length > 2 && (
                            <span className='text-[10px] text-muted-foreground'>
                              +{tags.length - 2}
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <div className='flex shrink-0 items-center gap-1.5'>
                          <Switch
                            checked={row.watchEnabled !== '0'}
                            disabled={
                              repoWatchMutation.isPending &&
                              repoWatchMutation.variables?.id === row.id
                            }
                            onCheckedChange={(checked) =>
                              row.id != null &&
                              repoWatchMutation.mutate({
                                id: row.id,
                                data: { watchEnabled: checked },
                              })
                            }
                            aria-label={`监控 ${row.title}`}
                          />
                          <span className='text-xs text-muted-foreground'>
                            {row.watchEnabled !== '0' ? '监控中' : '已暂停'}
                          </span>
                        </div>
                        <Select
                          value={normalizeWatchEvents(row.watchEvents)}
                          disabled={
                            repoWatchMutation.isPending &&
                            repoWatchMutation.variables?.id === row.id
                          }
                          onValueChange={(v) =>
                            row.id != null &&
                            repoWatchMutation.mutate({
                              id: row.id,
                              data: { watchEvents: v },
                            })
                          }
                        >
                          <SelectTrigger className='h-7 w-[114px] shrink-0 text-xs'>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value='commit,release'>
                              发版+提交
                            </SelectItem>
                            <SelectItem value='release'>仅发版</SelectItem>
                            <SelectItem value='commit'>仅提交</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className='mt-1.5 flex w-full min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground'>
                        {row.lastReleaseTag ? (
                          <a
                            href={
                              row.lastReleaseUrl ||
                              `${row.repoUrl}/releases`
                            }
                            target='_blank'
                            rel='noopener noreferrer'
                            className='inline-flex max-w-[92px] min-w-0 shrink items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-accent'
                            title={row.lastReleaseName || row.lastReleaseTag}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <TagIcon className='size-2.5 shrink-0' />
                            <span className='truncate'>{row.lastReleaseTag}</span>
                          </a>
                        ) : null}
                        {row.baselineDone !== '1' ? (
                          <span className='truncate'>待首次建基线</span>
                        ) : row.lastCommitMessage ? (
                          <span
                            className='min-w-0 flex-1 truncate'
                            title={row.lastCommitMessage}
                          >
                            {row.lastCommitMessage}
                          </span>
                        ) : (
                          <span className='truncate'>暂无提交信息</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className='inline-flex cursor-default items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground'>
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                rag.dotClassName
                              )}
                            />
                            {rag.text}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent
                          side='bottom'
                          className='max-w-64 break-words'
                        >
                          {rag.label}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <div className='space-y-1 leading-tight'>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className='flex items-center gap-1.5 whitespace-nowrap text-xs'>
                              <span className='shrink-0 text-muted-foreground'>远端提交</span>
                              <span className='font-mono text-foreground'>
                                {formatRepoTime(row.lastCommitAt)}
                              </span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side='bottom'>
                            作者最近一次 commit 的提交时间（监控自动同步）
                          </TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className='flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground'>
                              <span className='shrink-0'>本地资料</span>
                              <span className='font-mono'>{formatRepoTime(row.updateTime)}</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side='bottom'>
                            本地记录最后修改时间（刷新远端信息、编辑、调整订阅等）
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex items-center justify-end gap-1'>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground'
                              disabled={
                                refreshMutation.isPending &&
                                refreshMutation.variables === row.id
                              }
                              onClick={() =>
                                row.id != null &&
                                refreshMutation.mutate(row.id)
                              }
                            >
                              <CloudDownload
                                className={cn(
                                  'size-4',
                                  refreshMutation.isPending &&
                                    refreshMutation.variables === row.id &&
                                    'animate-pulse'
                                )}
                              />
                              <span className='sr-only'>刷新远端信息</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>刷新远端信息</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground'
                              onClick={() => openEdit(row.id)}
                            >
                              <Pencil className='size-4' />
                              <span className='sr-only'>编辑</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>编辑</TooltipContent>
                        </Tooltip>
                        {row.syncRag === '1' && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                className='size-8 text-muted-foreground'
                                disabled={
                                  resyncMutation.isPending &&
                                  resyncMutation.variables === row.id
                                }
                                onClick={() =>
                                  row.id != null &&
                                  resyncMutation.mutate(row.id)
                                }
                              >
                                <RefreshCw
                                  className={cn(
                                    'size-4',
                                    resyncMutation.isPending &&
                                      resyncMutation.variables === row.id &&
                                      'animate-spin'
                                  )}
                                />
                                <span className='sr-only'>重新同步</span>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>重新同步 RAG</TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon'
                              className='size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400'
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className='size-4' />
                              <span className='sr-only'>删除</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>删除</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <ServerPagination
        total={total}
        pageNum={pagination.pageNum}
        pageSize={pagination.pageSize}
        disabled={isFetching}
        onPageChange={(pageNum) =>
          setPagination((p) => ({ ...p, pageNum }))
        }
        onPageSizeChange={(pageSize) =>
          setPagination({ pageNum: 1, pageSize })
        }
      />

      <GitHubRepoDialog
        key={`${editId ?? 'create'}-${dialogOpen ? 'open' : 'closed'}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        repoId={editId}
      />

      <GitHubWatchDialog open={watchDialogOpen} onOpenChange={setWatchDialogOpen} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除 GitHub 仓库'
        desc={`确定删除「${deleteTarget?.title ?? ''}」吗？已入库的文档与检索索引会一并清理。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget?.id != null) {
            deleteMutation.mutate(deleteTarget.id)
          }
        }}
      />
    </PageShell>
  )
}
