import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

interface ServerPaginationProps {
  total: number
  pageNum: number
  pageSize: number
  pageSizeOptions?: number[]
  onPageChange: (pageNum: number) => void
  onPageSizeChange: (pageSize: number) => void
  disabled?: boolean
  className?: string
}

/**
 * 服务端分页控件(后端 pageNum/pageSize 约定)
 */
export function ServerPagination({
  total,
  pageNum,
  pageSize,
  pageSizeOptions = [10, 20, 50, 100],
  onPageChange,
  onPageSizeChange,
  disabled,
  className,
}: ServerPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 py-2',
        className
      )}
    >
      <p className='text-sm text-muted-foreground'>共 {total} 条</p>
      <div className='flex items-center gap-4 sm:gap-6 lg:gap-8'>
        <div className='flex items-center gap-2'>
          <p className='font-medium text-sm whitespace-nowrap'>每页</p>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v))}
            disabled={disabled}
          >
            <SelectTrigger className='h-8 w-[88px] whitespace-nowrap [&>span]:w-full'>
              <SelectValue placeholder='选择条数' />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s} 条
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex items-center gap-2 text-sm whitespace-nowrap'>
          第 {pageNum} / {totalPages} 页
        </div>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon'
            className='size-8'
            onClick={() => onPageChange(pageNum - 1)}
            disabled={disabled || pageNum <= 1}
          >
            <ChevronLeft className='size-4' />
          </Button>
          <Button
            variant='outline'
            size='icon'
            className='size-8'
            onClick={() => onPageChange(pageNum + 1)}
            disabled={disabled || pageNum >= totalPages}
          >
            <ChevronRight className='size-4' />
          </Button>
        </div>
      </div>
    </div>
  )
}
