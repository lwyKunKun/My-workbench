import { useNavigate } from '@/admin/compat/router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlarmClock,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Database,
  FileText,
  FolderGit2,
  GitMerge,
  Image as ImageIcon,
  ListOrdered,
  MessageSquare,
  Network,
  Search,
  Sparkles,
  TextCursorInput,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { getAiUsageToday } from '@/admin/pw-api/ai-usage'
import { changeTaskStatus, listTasks } from '@/admin/pw-api/task'
import { listFlashNotes } from '@/admin/pw-api/flash'
import { listGitHubRepos } from '@/admin/pw-api/github-repo'
import { listKbDocuments } from '@/admin/pw-api/kb'
import { listMindMaps } from '@/admin/pw-api/mindmap'
import type { GitHubRepo, MindMap, Task } from '@/admin/pw-api/types'
import { formatDate } from '@/admin/pw-lib/format'
import { splitTags } from '@/admin/pw-lib/tags'
import { stripMarkdownTitle } from '@/admin/pw-lib/markdown-title'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/admin/components/ui/card'
import { PageShell } from '@/admin/components/layout/page-shell'
import { isOverdue, priorityBadgeClass, TASK_PRIORITY_META } from '@/admin/ported/tasks/lib'

/** 工作台「今日」页(/today):只读聚合今日事项与各模块最近动态,复用现有列表接口 */
export function TodayPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const today = new Date()
  const weekDay = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][
    today.getDay()
  ]

  const toggleMutation = useMutation({
    mutationFn: (task: Task) =>
      changeTaskStatus(task.id as number, task.status === '2' ? '0' : '2'),
    onSuccess: () => {
      toast.success('已更新任务状态')
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  return (
    <PageShell
      title='今日'
      description={`${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日 · ${weekDay}`}
    >
      <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
        {/* 今日/逾期待办 */}
        <TodaySection
          className='lg:col-span-2'
          title='今日待办'
          description='今日到期与逾期未完成的任务'
          queryKey={['tasks', 'today']}
          queryFn={() => listTasks({ pageNum: 1, pageSize: 20, scope: 'today' })}
          onMore={() => void navigate({ to: '/tasks' })}
          moreLabel='查看全部待办'
          emptyText='今天没有到期或逾期的任务'
          renderItems={(rows) =>
            rows.map((task) => {
              const done = task.status === '2'
              const overdue = isOverdue(task)
              return (
                <div key={task.id} className='flex items-start gap-3 py-1.5'>
                  <button
                    type='button'
                    aria-label={done ? '标记为待办' : '标记为已完成'}
                    className='mt-0.5 shrink-0'
                    disabled={toggleMutation.isPending}
                    onClick={() => toggleMutation.mutate(task)}
                  >
                    {done ? (
                      <CheckCircle2 className='size-4 text-emerald-600 dark:text-emerald-400' />
                    ) : (
                      <Circle className='size-4 text-muted-foreground/60 transition-colors hover:text-foreground' />
                    )}
                  </button>
                  <div className='min-w-0 flex-1'>
                    <div className='flex items-center gap-2'>
                      <button
                        type='button'
                        className='truncate text-left text-sm font-medium text-foreground hover:underline'
                        onClick={() =>
                          void navigate({ to: '/task', search: { id: task.id } })
                        }
                      >
                        {task.title}
                      </button>
                      <Badge
                        variant='outline'
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-0 text-[10px] font-normal',
                          priorityBadgeClass(task.priority)
                        )}
                      >
                        {TASK_PRIORITY_META[task.priority ?? '1'].label}
                      </Badge>
                    </div>
                    <div className='mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px]'>
                      {task.dueTime && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 font-mono',
                            overdue
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-muted-foreground'
                          )}
                        >
                          <CalendarClock className='size-3' />
                          {formatDate(task.dueTime).slice(0, 16)}
                          {overdue && ' · 已逾期'}
                        </span>
                      )}
                      {task.remindTime && (
                        <span className='inline-flex items-center gap-1 font-mono text-muted-foreground'>
                          <AlarmClock className='size-3' />
                          提醒 {formatDate(task.remindTime).slice(0, 16)}
                        </span>
                      )}
                      {splitTags(task.tags)
                        .slice(0, 3)
                        .map((tag) => (
                          <span key={tag} className='text-muted-foreground'>
                            #{tag}
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              )
            })
          }
        />

        {/* 今日 AI 用量 */}
        <AiUsageCard />

        {/* 最近闪念/笔记 */}
        <TodaySection
          title='最近闪念 / 笔记'
          description='按更新时间倒序,点击进入阅读'
          queryKey={['flash', 'today']}
          queryFn={() => listFlashNotes({ pageNum: 1, pageSize: 5 })}
          onMore={() => void navigate({ to: '/flash' })}
          moreLabel='进入闪念'
          emptyText='还没有闪念或笔记'
          renderItems={(rows) =>
            rows.map((note) => {
              const isNote = note.noteType === 'NOTE'
              return (
                <button
                  key={note.id}
                  type='button'
                  className='flex w-full items-start gap-2 rounded-lg py-1.5 text-left transition-colors hover:bg-muted/40'
                  onClick={() =>
                    void navigate(
                      isNote
                        ? { to: '/notes', search: { note: note.id } }
                        : { to: '/flash' }
                    )
                  }
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md',
                      isNote
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                    )}
                    aria-label={isNote ? '笔记' : '闪念'}
                  >
                    {isNote ? <Network className='size-3' /> : <Zap className='size-3' />}
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-sm text-foreground'>
                      {note.title || stripMarkdownTitle(note.content, 42) || '(无标题)'}
                    </span>
                    <span className='block text-[11px] text-muted-foreground'>
                      {isNote ? '笔记' : '闪念'} · {formatDate(note.updateTime).slice(0, 16)}
                    </span>
                  </span>
                </button>
              )
            })
          }
        />

        {/* 最近知识库文档 */}
        <TodaySection
          title='最近知识库文档'
          description='最新入库的知识库文档'
          queryKey={['kbDocuments', 'today']}
          queryFn={() => listKbDocuments({ pageNum: 1, pageSize: 5 })}
          onMore={() => void navigate({ to: '/kb/document' })}
          moreLabel='进入知识库'
          emptyText='知识库还没有文档'
          renderItems={(rows) =>
            rows.map((doc) => (
              <button
                key={doc.id}
                type='button'
                className='flex w-full items-center gap-2 rounded-lg py-1.5 text-left transition-colors hover:bg-muted/40'
                onClick={() => void navigate({ to: '/kb/document' })}
              >
                <span className='min-w-0 flex-1 truncate text-sm text-foreground'>
                  {doc.fileName || '(未命名)'}
                </span>
                <span className='shrink-0 font-mono text-[11px] text-muted-foreground'>
                  {formatDate(doc.createTime).slice(0, 10)}
                </span>
              </button>
            ))
          }
        />

        {/* 最近思维导图 */}
        <TodaySection
          title='最近思维导图'
          description='点击进入导图查看'
          queryKey={['mindMaps', 'today']}
          queryFn={() => listMindMaps({ pageNum: 1, pageSize: 5 })}
          onMore={() => void navigate({ to: '/mindmaps' })}
          moreLabel='进入思维导图'
          emptyText='还没有思维导图'
          renderItems={(rows) =>
            rows.map((map) => <MindMapRow key={map.id} map={map} />)
          }
        />

        {/* 最近 GitHub 项目 */}
        <TodaySection
          title='最近 GitHub 项目'
          description='点击进入 README 阅读'
          queryKey={['githubRepos', 'today']}
          queryFn={() => listGitHubRepos({ pageNum: 1, pageSize: 5 })}
          onMore={() => void navigate({ to: '/repos' })}
          moreLabel='进入 GitHub 项目'
          emptyText='还没有收藏的仓库'
          renderItems={(rows) =>
            rows.map((repo) => <RepoRow key={repo.id} repo={repo} />)
          }
        />
      </div>
    </PageShell>
  )
}

/** 导图行 */
function MindMapRow({ map }: { map: MindMap }) {
  const navigate = useNavigate()
  return (
    <button
      type='button'
      className='flex w-full items-center gap-2 rounded-lg py-1.5 text-left transition-colors hover:bg-muted/40'
      onClick={() => void navigate({ to: '/mindmaps' })}
    >
      <Network className='mt-0.5 size-3.5 shrink-0 text-muted-foreground' />
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-sm text-foreground'>{map.title}</span>
        <span className='block text-[11px] text-muted-foreground'>
          {map.nodeCount ?? 0} 节点 · {formatDate(map.updateTime).slice(0, 16)}
        </span>
      </span>
    </button>
  )
}

/** GitHub 项目行 */
function RepoRow({ repo }: { repo: GitHubRepo }) {
  const navigate = useNavigate()
  return (
    <button
      type='button'
      className='flex w-full items-center gap-2 rounded-lg py-1.5 text-left transition-colors hover:bg-muted/40'
      onClick={() => void navigate({ to: '/repos' })}
    >
      <FolderGit2 className='mt-0.5 size-3.5 shrink-0 text-muted-foreground' />
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-sm text-foreground'>{repo.title}</span>
        <span className='block truncate text-[11px] text-muted-foreground'>
          {repo.language ? `${repo.language} · ` : ''}★ {repo.stars ?? 0}
        </span>
      </span>
    </button>
  )
}

interface TodaySectionProps<T> {
  className?: string
  title: string
  description: string
  queryKey: readonly unknown[]
  queryFn: () => Promise<{ total: number; rows: T[] }>
  onMore: () => void
  moreLabel: string
  emptyText: string
  renderItems: (rows: T[]) => React.ReactNode
}

/** AI 功能码 → 图标(未知码回落 Sparkles) */
const AI_FEATURE_ICONS: Record<string, LucideIcon> = {
  kb_chat_answer: MessageSquare,
  kb_query_rewrite: TextCursorInput,
  kb_rerank: ListOrdered,
  flash_merge: GitMerge,
  flash_organize: FileText,
  image_generate: ImageIcon,
  embedding_query: Search,
  embedding_ingest: Database,
}

/** token 数字格式化(千分位) */
function fmtTokens(value?: number) {
  return (value ?? 0).toLocaleString('en-US')
}

/** 今日 AI 用量卡片:总量数字 + 按功能分布明细条(全局口径,失败降级空态) */
function AiUsageCard() {
  const navigate = useNavigate()
  const { data, isLoading } = useQuery({
    queryKey: ['aiUsage', 'today'],
    queryFn: getAiUsageToday,
  })

  const items = data?.items ?? []
  const grandTotal = data?.totalTokens ?? 0

  return (
    <Card className='gap-3 rounded-xl py-4 lg:col-span-2'>
      <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4'>
        <div className='space-y-1'>
          <CardTitle className='text-base'>AI 用量</CardTitle>
          <CardDescription>今日各 AI 功能 token 消耗(全局口径)</CardDescription>
        </div>
        <button
          type='button'
          className='flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground'
          onClick={() => void navigate({ to: '/models' })}
        >
          模型中心
          <ArrowRight className='size-3' />
        </button>
      </CardHeader>
      <CardContent className='px-4'>
        {isLoading ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>加载中…</p>
        ) : !data || data.callCount === 0 ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>
            今天还没有 AI 调用
          </p>
        ) : (
          <div className='space-y-3'>
            <div className='flex flex-wrap items-end justify-between gap-2'>
              <div className='flex items-baseline gap-2'>
                <span className='text-2xl font-bold tabular-nums'>
                  {fmtTokens(data.totalTokens)}
                </span>
                <span className='text-xs text-muted-foreground'>今日 tokens</span>
              </div>
              <div className='flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground'>
                <span>
                  输入{' '}
                  <span className='font-mono text-foreground'>
                    {fmtTokens(data.promptTokens)}
                  </span>
                </span>
                <span>
                  输出{' '}
                  <span className='font-mono text-foreground'>
                    {fmtTokens(data.completionTokens)}
                  </span>
                </span>
                <span>
                  调用{' '}
                  <span className='font-mono text-foreground'>
                    {fmtTokens(data.callCount)}
                  </span>{' '}
                  次
                </span>
              </div>
            </div>
            {items.length > 0 && (
              <div className='grid gap-x-6 gap-y-2 border-t border-border/60 pt-3 md:grid-cols-2'>
                {items.map((item) => {
                  const Icon = AI_FEATURE_ICONS[item.featureCode] ?? Sparkles
                  const pct =
                    grandTotal > 0
                      ? Math.max((item.totalTokens / grandTotal) * 100, 2)
                      : 0
                  return (
                    <div key={`${item.featureCode}|${item.modelName}`}>
                      <div className='flex items-center justify-between gap-2 text-xs'>
                        <span className='flex min-w-0 items-center gap-1.5 text-muted-foreground'>
                          <Icon className='size-3.5 shrink-0' />
                          <span className='truncate'>{item.featureName}</span>
                          {item.modelName && (
                            <span className='shrink-0 font-mono text-[10px] opacity-60'>
                              {item.modelName}
                            </span>
                          )}
                        </span>
                        <span className='shrink-0 font-mono tabular-nums'>
                          {fmtTokens(item.totalTokens)}
                          <span className='text-muted-foreground'>
                            {' '}
                            · {item.calls} 次
                          </span>
                        </span>
                      </div>
                      <div className='mt-1 h-1 w-full overflow-hidden rounded-full bg-muted'>
                        <div
                          className='h-full rounded-full bg-amber-500/50'
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** 通用板块卡片:独立请求、失败降级为空态,互不影响 */
function TodaySection<T extends { id?: number }>({
  className,
  title,
  description,
  queryKey,
  queryFn,
  onMore,
  moreLabel,
  emptyText,
  renderItems,
}: TodaySectionProps<T>) {
  const { data, isLoading } = useQuery({ queryKey, queryFn })
  const rows = data?.rows ?? []

  return (
    <Card className={cn('gap-3 rounded-xl py-4', className)}>
      <CardHeader className='flex flex-row items-center justify-between space-y-0 px-4'>
        <div className='space-y-1'>
          <CardTitle className='text-base'>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <button
          type='button'
          className='flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground'
          onClick={onMore}
        >
          {moreLabel}
          <ArrowRight className='size-3' />
        </button>
      </CardHeader>
      <CardContent className='px-4'>
        {isLoading ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>加载中…</p>
        ) : rows.length === 0 ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>{emptyText}</p>
        ) : (
          <div className='divide-y divide-border/60'>{renderItems(rows)}</div>
        )}
      </CardContent>
    </Card>
  )
}
