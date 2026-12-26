import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@/admin/compat/router'
import { Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { getPrompt, listPrompt, listPromptCategory } from '@/admin/pw-api/prompt'
import type { PromptInfo } from '@/admin/pw-api/types'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { promptTypeText } from '@/admin/pw-lib/format'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import { ToolSheet } from './tool-sheet'

function PromptRow({
  prompt,
  inserting,
  onInsert,
}: {
  prompt: PromptInfo
  inserting: boolean
  onInsert: (prompt: PromptInfo) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const detailQuery = useQuery({
    queryKey: ['promptDetail', prompt.id],
    queryFn: () => getPrompt(prompt.id!),
    enabled: expanded && prompt.id !== undefined,
  })
  const content = detailQuery.data?.content ?? prompt.content

  return (
    <li className='rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
      <div className='flex items-start gap-2 px-3 py-2'>
        <Sparkles className='mt-0.5 size-3.5 shrink-0 text-amber-500' />
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-medium text-foreground'>
            {prompt.title || '未命名提示词'}
          </p>
          <p className='mt-0.5 line-clamp-2 text-[11px] leading-5 text-muted-foreground'>
            {prompt.description || prompt.categoryName || '暂无描述'}
          </p>
          <div className='mt-1 flex flex-wrap items-center gap-1 font-mono text-[10px] text-muted-foreground'>
            {prompt.categoryName && <span>{prompt.categoryName}</span>}
            {prompt.promptType && (
              <span>· {promptTypeText[prompt.promptType]}</span>
            )}
            {typeof prompt.usageCount === 'number' && (
              <span>· 使用 {prompt.usageCount}</span>
            )}
          </div>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          <Button
            type='button'
            size='sm'
            disabled={inserting}
            onClick={() => onInsert(prompt)}
            className='h-7 bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90'
          >
            {inserting ? <Loader2 className='size-3 animate-spin' /> : '插入'}
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => setExpanded((value) => !value)}
            className='h-7 px-2.5 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            {expanded ? '收起' : '预览'}
          </Button>
        </div>
      </div>
      {expanded && (
        <div className='mx-3 mb-3 max-h-56 overflow-y-auto rounded-lg border border-border bg-muted p-2 text-xs'>
          {detailQuery.isLoading ? (
            <p className='flex items-center gap-2 text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              加载内容...
            </p>
          ) : content?.trim() ? (
            <MarkdownViewer
              content={content}
              className='text-muted-foreground'
            />
          ) : (
            <p className='text-muted-foreground'>该提示词暂无正文</p>
          )}
        </div>
      )}
    </li>
  )
}

/** 提示词库抽屉:搜索/分类筛选、预览、插入正文到输入框 */
export function PromptToolSheet() {
  const navigate = useNavigate()
  const activeTool = useWorkspaceStore((s) => s.workspace.activeTool)
  const closeTool = useWorkspaceStore((s) => s.workspace.closeTool)
  const seedComposer = useWorkspaceStore((s) => s.workspace.seedComposer)
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const open = activeTool === 'prompt'

  const promptsQuery = useQuery({
    queryKey: ['workspacePrompts', 'list', query, categoryId],
    queryFn: () =>
      listPrompt({
        pageNum: 1,
        pageSize: 50,
        status: '0',
        title: query.trim() || undefined,
        categoryId: categoryId === 'all' ? undefined : Number(categoryId),
      }),
    enabled: open,
    staleTime: 30 * 1000,
  })
  const categoriesQuery = useQuery({
    queryKey: ['promptCategories', { name: '', status: '' }],
    queryFn: () => listPromptCategory(),
    staleTime: 60 * 1000,
    enabled: open,
  })
  const prompts = promptsQuery.data?.rows ?? []
  const categories = categoriesQuery.data ?? []

  const handleInsert = async (prompt: PromptInfo) => {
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
      closeTool()
      // 输入框只存在于对话页:从 /repos 等页面插入时跳回去,让用户直接看到内容
      void navigate({ to: '/' })
      toast.success('已插入提示词')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '加载提示词失败')
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <ToolSheet
      open={open}
      onClose={closeTool}
      title='提示词库'
      description='挑选常用提示词，直接插入当前对话输入框'
    >
      <div className='shrink-0 space-y-2 border-b border-border px-4 py-3'>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='搜索提示词标题'
          className='h-8 text-xs'
          aria-label='搜索提示词'
        />
        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger className='h-8 w-full text-xs'>
            <SelectValue placeholder='全部分类' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>全部分类</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={String(category.id)}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto px-4 py-3'>
        {promptsQuery.isLoading ? (
          <p className='flex items-center gap-2 text-xs text-muted-foreground'>
            <Loader2 className='size-3.5 animate-spin' />
            加载提示词...
          </p>
        ) : prompts.length === 0 ? (
          <p className='py-8 text-center text-xs text-muted-foreground'>
            没有匹配的提示词
          </p>
        ) : (
          <ul className='space-y-1.5'>
            {prompts.map((prompt) => (
              <PromptRow
                key={prompt.id}
                prompt={prompt}
                inserting={loadingId === prompt.id}
                onInsert={(item) => void handleInsert(item)}
              />
            ))}
          </ul>
        )}
      </div>

      <div className='flex shrink-0 gap-3 border-t border-border px-4 py-2.5 text-xs'>
        <Link
          to='/prompt/info'
          className='text-muted-foreground hover:text-foreground'
        >
          管理提示词
        </Link>
        <Link
          to='/prompt/category'
          className='text-muted-foreground hover:text-foreground'
        >
          管理分类
        </Link>
      </div>
    </ToolSheet>
  )
}
