import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@/admin/compat/router'
import {
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { getGitHubRepo } from '@/admin/pw-api/github-repo'
import type { GitHubRepo } from '@/admin/pw-api/types'
import { splitTags } from '@/admin/pw-lib/tags'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface GitHubRepoViewDialogProps {
  repo: GitHubRepo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** 折叠 ./ 与 ../,得到仓库内相对路径 */
function normalizeRepoPath(path: string): string {
  const stack: string[] = []
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      stack.pop()
      continue
    }
    stack.push(segment)
  }
  return stack.join('/')
}

/**
 * README 中的相对地址解析:图片走 raw.githubusercontent.com,
 * 链接走 github.com/blob,避免把仓库内资源解析到工作台自身域名下。
 * owner/repoName 缺失时从 repoUrl 反推兜底——相对链接绝不能以未解析形态留在
 * 页面上（会被浏览器按当前 /admin 路径解析成站内跳转）。
 */
function resolveRepoUrl(
  url: string,
  owner: string | undefined,
  repoName: string | undefined,
  kind: 'image' | 'link',
  repoUrl?: string
): string {
  const value = url.trim()
  if (!value || value.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return value
  }
  if (value.startsWith('//')) return `https:${value}`

  let o = owner?.trim()
  let r = repoName?.trim()
  if (!o || !r) {
    const m = (repoUrl ?? '').match(/github\.com\/([^/]+)\/([^/#?]+)/i)
    if (m) {
      o = o || m[1]
      r = r || m[2]
    }
  }
  if (!o || !r) return value
  const path = normalizeRepoPath(value.replace(/^\/+/, ''))
  if (!path) return value
  return kind === 'image'
    ? `https://raw.githubusercontent.com/${o}/${r}/HEAD/${path}`
    : `https://github.com/${o}/${r}/blob/HEAD/${path}`
}

/**
 * 工作台 README 阅读弹窗:宽幅居中,完整渲染 README,支持外链/复制地址/去控制台编辑。
 */
export function GitHubRepoViewDialog({
  repo,
  open,
  onOpenChange,
}: GitHubRepoViewDialogProps) {
  const navigate = useNavigate()
  const detailQuery = useQuery({
    queryKey: ['githubRepo', repo?.id],
    queryFn: () => getGitHubRepo(repo?.id as number),
    enabled: open && repo?.id != null,
  })

  const current = detailQuery.data ?? repo
  const tags = splitTags(current?.tags)
  const readme = current?.readmeContent?.trim() ?? ''

  const resolveReadmeUrl = useCallback(
    (url: string, kind: 'image' | 'link') =>
      resolveRepoUrl(url, current?.owner, current?.repoName, kind, current?.repoUrl),
    [current?.owner, current?.repoName, current?.repoUrl]
  )

  const copyRepoUrl = async () => {
    if (!current?.repoUrl) return
    try {
      await navigator.clipboard.writeText(current.repoUrl)
      toast.success('已复制仓库地址')
    } catch {
      toast.error('复制失败,请手动选择地址')
    }
  }

  const goEdit = () => {
    if (current?.id == null) return
    onOpenChange(false)
    void navigate({ to: '/github', search: { id: current.id } })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className='flex h-[85vh] w-[92vw] max-w-[960px] flex-col gap-0 overflow-hidden rounded-xl border-border bg-white p-0 shadow-xl sm:max-w-[960px] dark:bg-[#16161A]'
      >
        <DialogTitle className='sr-only'>
          {current?.title ?? 'GitHub 仓库'}
        </DialogTitle>
        <DialogDescription className='sr-only'>
          阅读仓库 README,按 Esc 关闭
        </DialogDescription>

        <header className='flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-3'>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <h2 className='truncate text-sm font-semibold text-foreground'>
                {current?.title ?? 'GitHub 仓库'}
              </h2>
              <span className='font-mono text-[11px] text-muted-foreground'>
                {current?.language || '未知语言'} · ★ {current?.stars ?? 0}
              </span>
            </div>
            {current?.description && (
              <p className='mt-1 line-clamp-1 text-xs text-muted-foreground'>
                {current.description}
              </p>
            )}
            {tags.length > 0 && (
              <div className='mt-1.5 flex flex-wrap items-center gap-1.5'>
                {tags.slice(0, 6).map((tag) => (
                  <Badge
                    key={tag}
                    variant='outline'
                    className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                  >
                    #{tag}
                  </Badge>
                ))}
                {tags.length > 6 && (
                  <span className='text-[10px] text-muted-foreground'>
                    +{tags.length - 6}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className='flex shrink-0 items-center gap-1'>
            {current?.repoUrl && (
              <Button asChild variant='outline' size='sm' className='h-8 gap-1.5 px-2.5 text-xs'>
                <a
                  href={current.repoUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <ExternalLink className='size-3.5' strokeWidth={1.75} />
                  打开 GitHub 原址
                </a>
              </Button>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-8 text-muted-foreground'
                  onClick={() => void copyRepoUrl()}
                  aria-label='复制仓库地址'
                >
                  <Copy className='size-4' />
                </Button>
              </TooltipTrigger>
              <TooltipContent>复制仓库地址</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-8 text-muted-foreground'
                  onClick={goEdit}
                  aria-label='去控制台编辑'
                >
                  <Pencil className='size-4' />
                </Button>
              </TooltipTrigger>
              <TooltipContent>去控制台编辑</TooltipContent>
            </Tooltip>
            <DialogClose asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-8 text-muted-foreground'
                aria-label='关闭'
              >
                <X className='size-4' />
              </Button>
            </DialogClose>
          </div>
        </header>

        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          {detailQuery.isLoading ? (
            <div className='flex h-full items-center justify-center'>
              <Loader2 className='size-5 animate-spin text-muted-foreground' />
            </div>
          ) : readme ? (
            <MarkdownViewer
              content={readme}
              allowHtml
              resolveUrl={resolveReadmeUrl}
            />
          ) : (
            <div className='flex h-full flex-col items-center justify-center gap-2 text-center'>
              <span className='flex size-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
                <FileText className='size-5' strokeWidth={1.75} />
              </span>
              <p className='text-sm font-medium text-foreground'>
                暂无 README 存档
              </p>
              <p className='text-xs text-muted-foreground'>
                可前往控制台拉取远端 README,或上传本地 .md 文件
              </p>
              <Button variant='outline' size='sm' className='mt-1' onClick={goEdit}>
                <Pencil className='size-3.5' />
                去控制台编辑
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
