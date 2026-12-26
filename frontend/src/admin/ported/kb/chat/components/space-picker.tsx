import { useMemo, useState } from 'react'
import { Link } from '@/admin/compat/router'
import { AtSign, Check, ChevronDown, Loader2 } from 'lucide-react'
import type { KbSpace } from '@/admin/pw-api/types'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'

interface SpacePickerProps {
  spaces: KbSpace[]
  spaceId?: number
  loading?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (spaceId: number) => void
}

/** 输入框内的知识库空间选择器(@ 快捷键可唤起) */
export function SpacePicker({
  spaces,
  spaceId,
  loading,
  open,
  onOpenChange,
  onSelect,
}: SpacePickerProps) {
  const [query, setQuery] = useState('')
  const current = spaces.find((space) => space.id === spaceId)

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return spaces
    return spaces.filter((space) =>
      (space.name ?? '').toLowerCase().includes(keyword)
    )
  }, [spaces, query])

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          aria-label='选择知识库空间'
          className='h-7 max-w-[180px] gap-1.5 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
        >
          <AtSign className='size-3.5 shrink-0' />
          <span className='truncate'>{current?.name ?? '选择空间'}</span>
          <ChevronDown className='size-3 shrink-0 opacity-60' />
        </Button>
      </PopoverTrigger>
      <PopoverContent side='top' align='start' className='w-72 p-2'>
        <div className='px-1 pb-2 text-[11px] font-medium text-muted-foreground'>
          选择知识库空间
        </div>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='搜索空间'
          className='h-8 text-xs'
          aria-label='搜索知识库空间'
        />
        <div className='mt-1 max-h-64 overflow-y-auto'>
          {loading ? (
            <p className='flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              加载空间...
            </p>
          ) : filtered.length === 0 ? (
            <p className='px-2 py-3 text-xs text-muted-foreground'>
              没有匹配的空间
            </p>
          ) : (
            filtered.map((space) => (
              <button
                key={space.id}
                type='button'
                onClick={() => {
                  if (space.id === undefined) return
                  onSelect(space.id)
                  onOpenChange(false)
                }}
                className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-foreground hover:bg-accent'
              >
                <span className='truncate'>{space.name}</span>
                {space.id === spaceId && (
                  <Check className='ms-auto size-3.5 shrink-0 text-primary' />
                )}
              </button>
            ))
          )}
        </div>
        <div className='mt-1 border-t border-border pt-1'>
          <Link
            to='/kb/space'
            className='block rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            管理知识库空间
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
