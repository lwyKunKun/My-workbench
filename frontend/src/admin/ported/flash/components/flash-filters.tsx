import { Combine, RotateCcw, Search, X } from 'lucide-react'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

export type FlashScope = 'all' | 'FLASH' | 'NOTE' | 'pinned'

const SCOPES: Array<{ value: FlashScope; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'FLASH', label: '闪念' },
  { value: 'NOTE', label: '笔记' },
  { value: 'pinned', label: '置顶' },
]

interface FlashFiltersProps {
  scope: FlashScope
  onScopeChange: (scope: FlashScope) => void
  tag: string
  onTagChange: (tag: string) => void
  tags: string[]
  keyword: string
  onKeywordChange: (keyword: string) => void
  selecting: boolean
  selectedCount: number
  onToggleSelecting: () => void
  onMerge: () => void
}

/** 顶部筛选:类型段选 + 标签过滤 + 关键词即时筛选 + 合并整理多选模式 */
export function FlashFilters({
  scope,
  onScopeChange,
  tag,
  onTagChange,
  tags,
  keyword,
  onKeywordChange,
  selecting,
  selectedCount,
  onToggleSelecting,
  onMerge,
}: FlashFiltersProps) {
  const hasFilter = scope !== 'all' || tag !== '' || keyword !== ''

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <div className='flex items-center rounded-lg border border-border bg-card p-0.5'>
        {SCOPES.map((option) => (
          <button
            key={option.value}
            type='button'
            onClick={() => onScopeChange(option.value)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs transition-colors',
              scope === option.value
                ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <Select
        value={tag || 'all'}
        onValueChange={(value) => onTagChange(value === 'all' ? '' : value)}
      >
        <SelectTrigger size='sm' className='h-8 w-36 rounded-lg text-xs'>
          <SelectValue placeholder='按标签筛选' />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='all'>全部标签</SelectItem>
          {tags.map((item) => (
            <SelectItem key={item} value={item}>
              #{item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className='relative'>
        <Search className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground' />
        <Input
          value={keyword}
          onChange={(event) => onKeywordChange(event.target.value)}
          placeholder='搜索标题与内容…'
          className='h-8 w-48 rounded-lg pl-7 text-xs'
        />
        {keyword && (
          <button
            type='button'
            aria-label='清空搜索'
            onClick={() => onKeywordChange('')}
            className='absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
          >
            <X className='size-3.5' />
          </button>
        )}
      </div>

      {hasFilter && (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => {
            onScopeChange('all')
            onTagChange('')
            onKeywordChange('')
          }}
          className='h-8 gap-1 rounded-lg px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
        >
          <RotateCcw className='size-3.5' />
          重置
        </Button>
      )}

      <div className='ms-auto flex items-center gap-2'>
        {selecting ? (
          <>
            <span className='text-xs text-muted-foreground'>
              已选 {selectedCount} 条
            </span>
            <Button
              type='button'
              size='sm'
              disabled={selectedCount < 2}
              onClick={onMerge}
              className='h-8 gap-1 rounded-lg bg-zinc-950 px-3 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
            >
              <Combine className='size-3.5' />
              AI 整理成笔记
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={onToggleSelecting}
              className='h-8 rounded-lg px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
            >
              取消
            </Button>
          </>
        ) : (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={onToggleSelecting}
            className='h-8 gap-1 rounded-lg border-border px-3 text-xs shadow-none'
          >
            <Combine className='size-3.5' />
            合并整理
          </Button>
        )}
      </div>
    </div>
  )
}
