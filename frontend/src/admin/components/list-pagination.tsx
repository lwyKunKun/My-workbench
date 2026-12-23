import { Button } from '@/admin/components/ui/button'

const SIZE_OPTIONS = [10, 15, 20, 30, 50, 100]

interface ListPaginationProps {
  total: number
  pageNum: number
  pageSize: number
  onPageNum: (p: number) => void
  /** 切换每页条数；组件内部会回到第 1 页再回调 */
  onPageSize: (s: number) => void
  className?: string
}

/** 列表分页条：共 N 条 · 每页条数选择 · 上一页/下一页（全后台列表页共用） */
export function ListPagination({
  total,
  pageNum,
  pageSize,
  onPageNum,
  onPageSize,
  className,
}: ListPaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className={'flex flex-wrap items-center gap-3 text-xs text-muted-foreground ' + (className ?? '')}>
      <span>
        共 {total} 条 · 第 {pageNum}/{pages} 页
      </span>
      <label className="flex items-center gap-1.5">
        每页
        <select
          className="h-7 rounded-lg border border-input bg-muted px-1.5 text-xs"
          value={pageSize}
          onChange={(e) => {
            onPageSize(Number(e.target.value))
            onPageNum(1)
          }}
        >
          {SIZE_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        条
      </label>
      <Button
        size="xs"
        variant="outline"
        disabled={pageNum <= 1}
        onClick={() => onPageNum(pageNum - 1)}
      >
        上一页
      </Button>
      <Button
        size="xs"
        variant="outline"
        disabled={pageNum >= pages}
        onClick={() => onPageNum(pageNum + 1)}
      >
        下一页
      </Button>
    </div>
  )
}
