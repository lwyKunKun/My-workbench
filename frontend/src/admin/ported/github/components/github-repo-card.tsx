import { ExternalLink } from 'lucide-react'
import type { GitHubRepo } from '@/admin/pw-api/types'
import { ragStatusMeta } from '@/admin/pw-lib/rag-status'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'

interface GitHubRepoCardProps {
  repo: GitHubRepo
  onOpen: (repo: GitHubRepo) => void
}

/**
 * 工作台仓库卡片:名称 + 外链、简介、语言/Star/标签与 RAG 状态点。
 */
export function GitHubRepoCard({ repo, onOpen }: GitHubRepoCardProps) {
  const tags = splitTags(repo.tags)
  const rag = ragStatusMeta(repo)
  return (
    <div
      role='button'
      tabIndex={0}
      onClick={() => onOpen(repo)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(repo)
        }
      }}
      className='group flex min-h-[160px] cursor-pointer flex-col rounded-xl border border-[#E5E5E7] bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300 focus-visible:border-zinc-400 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none dark:border-[#26262C] dark:bg-[#16161A] dark:shadow-none dark:hover:border-[#3A3A42]'
    >
      <div className='flex items-start justify-between gap-3'>
        <h3 className='line-clamp-1 text-sm font-semibold text-foreground'>
          {repo.title}
        </h3>
        {repo.repoUrl && (
          <a
            href={repo.repoUrl}
            target='_blank'
            rel='noopener noreferrer'
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className='shrink-0 text-muted-foreground transition-colors hover:text-foreground'
            aria-label='打开 GitHub 原仓库'
          >
            <ExternalLink className='size-3.5' strokeWidth={1.75} />
          </a>
        )}
      </div>

      <p className='mt-1.5 line-clamp-2 min-h-10 text-xs leading-5 text-muted-foreground'>
        {repo.description || '暂无简介'}
      </p>

      <div className='mt-auto flex flex-wrap items-center gap-1.5 pt-3'>
        <Badge
          variant='outline'
          className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
        >
          {repo.language || '未知语言'}
        </Badge>
        <span className='font-mono text-[11px] text-muted-foreground'>
          ★ {repo.stars ?? 0}
        </span>
        {tags.slice(0, 3).map((tag) => (
          <Badge
            key={tag}
            variant='outline'
            className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
          >
            #{tag}
          </Badge>
        ))}
        {tags.length > 3 && (
          <span className='text-[10px] text-muted-foreground'>
            +{tags.length - 3}
          </span>
        )}
        <span
          className='ms-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground'
          title={rag.label}
        >
          <span className={cn('size-1.5 rounded-full', rag.dotClassName)} />
          {rag.text}
        </span>
      </div>
    </div>
  )
}
