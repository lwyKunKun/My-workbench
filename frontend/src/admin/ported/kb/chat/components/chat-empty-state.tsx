import {
  Braces,
  Compass,
  FolderClock,
  NotebookPen,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/admin/pw-lib/utils'

interface ChatEmptyStateProps {
  nickname?: string
  username?: string
  spaceName?: string
  canSummarize: boolean
  onSummarize: () => void
  onOpenPrompts: () => void
  onOpenKb: () => void
  /** 预填「编译进 Wiki」引导语到输入框（配合 llm_wiki Skill + 文件工具落盘） */
  onCompileWiki: () => void
}

interface QuickAction {
  title: string
  description: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

/** 新对话空状态:欢迎语 + 四个紧凑快捷启动卡片 */
export function ChatEmptyState({
  nickname,
  username,
  spaceName,
  canSummarize,
  onSummarize,
  onOpenPrompts,
  onOpenKb,
  onCompileWiki,
}: ChatEmptyStateProps) {
  const displayName =
    username?.trim().toLowerCase() === 'admin' ? '' : nickname?.trim()
  const actions: QuickAction[] = [
    {
      title: '编译到 Wiki',
      description: '把素材摄取进个人 Wiki 并落盘',
      icon: NotebookPen,
      onClick: onCompileWiki,
    },
    {
      title: '总结当前空间',
      description: '基于核心文档提炼要点与结论',
      icon: Compass,
      onClick: onSummarize,
      disabled: !canSummarize,
    },
    {
      title: '调用开发提示词',
      description: '从提示词库挑选并插入输入框',
      icon: Braces,
      onClick: onOpenPrompts,
    },
    {
      title: '查看最近入库',
      description: '浏览当前空间的文档与摄取状态',
      icon: FolderClock,
      onClick: onOpenKb,
    },
  ]

  return (
    <div className='flex flex-col items-center text-center'>
      <span className='mb-5 flex size-12 items-center justify-center rounded-2xl border border-zinc-200/80 bg-zinc-100 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100'>
        <Zap className='size-6' strokeWidth={1.75} />
      </span>
      <h1 className='text-2xl font-semibold tracking-tight text-foreground'>
        {displayName
          ? `${greeting()}，${displayName}`
          : '早上好，开始今天的工作'}
      </h1>
      <p className='mt-2 text-sm text-muted-foreground'>
        从个人知识出发：Wiki 整理 · 知识库回忆 · 对话表达
      </p>
      {spaceName && (
        <p className='mt-1 text-xs text-muted-foreground'>
          当前空间 · {spaceName}
        </p>
      )}

      <div className='mt-8 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4'>
        {actions.map((action) => (
          <button
            key={action.title}
            type='button'
            onClick={action.onClick}
            disabled={action.disabled}
            className={cn(
              'group flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors dark:shadow-none',
              'hover:border-zinc-300 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none dark:hover:border-[#3A3A42]',
              'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-card'
            )}
          >
            <span className='flex size-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 transition-colors group-hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:group-hover:bg-zinc-700'>
              <action.icon className='size-4' strokeWidth={1.75} />
            </span>
            <span className='text-sm font-medium text-foreground'>
              {action.title}
            </span>
            <span className='text-xs leading-5 text-muted-foreground'>
              {action.description}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
