import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import { Loader2, Plus, Slash } from 'lucide-react'
import { toast } from 'sonner'
import { getPrompt, listPrompt } from '@/admin/pw-api/prompt'
import type { PromptInfo } from '@/admin/pw-api/types'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'

interface PromptQuickPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** 输入框 / 快捷提示词浮层:搜索并插入提示词正文 */
export function PromptQuickPicker({
  open,
  onOpenChange,
}: PromptQuickPickerProps) {
  const [query, setQuery] = useState('')
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const seedComposer = useWorkspaceStore((s) => s.workspace.seedComposer)

  const promptsQuery = useQuery({
    queryKey: ['workspacePrompts', 'quick'],
    queryFn: () => listPrompt({ pageNum: 1, pageSize: 50, status: '0' }),
    staleTime: 60 * 1000,
    enabled: open,
  })

  const prompts = useMemo(() => {
    const rows = promptsQuery.data?.rows ?? []
    const keyword = query.trim().toLowerCase()
    if (!keyword) return rows
    return rows.filter((prompt) =>
      [prompt.title, prompt.description, prompt.categoryName]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword))
    )
  }, [promptsQuery.data, query])

  const handleSelect = async (prompt: PromptInfo) => {
    if (prompt.id === undefined) return
    setLoadingId(prompt.id)
    try {
      let content = prompt.content
      if (!content?.trim()) {
        const detail = await getPrompt(prompt.id)
        content = detail.content
      }
      if (!content?.trim()) {
        toast.error('该提示词还没有内容')
        return
      }
      seedComposer(content)
      onOpenChange(false)
      toast.success('已插入提示词')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '加载提示词失败')
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          aria-label='插入提示词'
          className='h-7 gap-1.5 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
        >
          <Slash className='size-3.5' />
          <span className='hidden sm:inline'>提示词</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side='top' align='start' className='w-80 p-2'>
        <div className='px-1 pb-2 text-[11px] font-medium text-muted-foreground'>
          快捷提示词
        </div>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='搜索标题、分类或描述'
          className='h-8 text-xs'
          aria-label='搜索提示词'
        />
        <div className='mt-1 max-h-72 overflow-y-auto'>
          {promptsQuery.isLoading ? (
            <p className='flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              加载提示词...
            </p>
          ) : prompts.length === 0 ? (
            <p className='px-2 py-3 text-xs text-muted-foreground'>
              没有匹配的提示词
            </p>
          ) : (
            prompts.map((prompt) => (
              <button
                key={prompt.id}
                type='button'
                onClick={() => void handleSelect(prompt)}
                disabled={loadingId !== null}
                className='flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent disabled:opacity-60'
              >
                <Plus className='mt-0.5 size-3.5 shrink-0 text-amber-500' />
                <span className='min-w-0'>
                  <span className='block truncate text-sm text-foreground'>
                    {prompt.title || '未命名提示词'}
                  </span>
                  <span className='block truncate text-[11px] text-muted-foreground'>
                    {prompt.categoryName || prompt.description || '插入正文'}
                  </span>
                </span>
                {loadingId === prompt.id && (
                  <Loader2 className='ms-auto mt-0.5 size-3.5 shrink-0 animate-spin text-muted-foreground' />
                )}
              </button>
            ))
          )}
        </div>
        <div className='mt-1 border-t border-border pt-1'>
          <Link
            to='/prompt/info'
            className='block rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            管理提示词库
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
