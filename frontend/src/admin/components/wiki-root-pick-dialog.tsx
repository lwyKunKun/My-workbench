import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { listWikiRoots, type WikiRoot } from '@/admin/pw-api/life'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

export type WikiRootPickDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 对话框标题 */
  title: string
  /** 说明文案（可选，可含动态内容） */
  description?: React.ReactNode
  /** 确认按钮文案 */
  confirmText?: string
  /** 提交中 */
  loading?: boolean
  /** 确认时带回选中的 rootCode 与根信息 */
  onConfirm: (root: WikiRoot) => void
}

/**
 * 沉淀草稿 / 闪念提升共用：选择目标 Wiki 根后再写入磁盘。
 * 仅一个根时仍展示选择器（标明默认），避免多根上线后行为突变。
 */
export function WikiRootPickDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = '确认',
  loading = false,
  onConfirm,
}: WikiRootPickDialogProps) {
  const rootsQuery = useQuery({
    queryKey: ['wikiRoots'],
    queryFn: listWikiRoots,
    enabled: open,
    staleTime: 30_000,
  })
  const roots = rootsQuery.data ?? []
  const defaultCode = useMemo(() => {
    const d = roots.find((r) => r.isDefault) ?? roots[0]
    return d?.code ?? ''
  }, [roots])
  const [rootCode, setRootCode] = useState('')

  useEffect(() => {
    if (open && defaultCode) setRootCode(defaultCode)
  }, [open, defaultCode])

  const selected = roots.find((r) => r.code === rootCode) ?? roots[0]
  const canSubmit = Boolean(selected) && !loading && !rootsQuery.isLoading

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription asChild>
              <div className='text-sm text-muted-foreground'>{description}</div>
            </DialogDescription>
          ) : (
            <DialogDescription className='sr-only'>选择目标 Wiki 根</DialogDescription>
          )}
        </DialogHeader>

        <div className='space-y-2 py-1'>
          <label className='text-sm font-medium text-foreground'>目标 Wiki 根</label>
          {rootsQuery.isLoading ? (
            <div className='flex h-9 items-center gap-2 text-xs text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              加载 Wiki 根…
            </div>
          ) : roots.length === 0 ? (
            <p className='text-sm text-destructive'>
              还没有启用的 Wiki 根，请先到「个人 Wiki → 管理根」创建。
            </p>
          ) : (
            <>
              <Select value={rootCode || defaultCode} onValueChange={setRootCode}>
                <SelectTrigger className='w-full'>
                  <SelectValue placeholder='选择 Wiki 根' />
                </SelectTrigger>
                <SelectContent>
                  {roots.map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.name}
                      {r.isDefault ? ' · 默认' : ''}
                      {r.pathExists === false ? ' · 路径缺失' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selected && (
                <p className='text-[11px] leading-5 text-muted-foreground'>
                  写入根「{selected.name}」
                  {selected.spaceName ? ` · 检索空间「${selected.spaceName}」` : ''}
                  {selected.pathExists === false && (
                    <span className='text-destructive'> · 磁盘路径不存在，写入可能失败</span>
                  )}
                </p>
              )}
            </>
          )}
        </div>

        <DialogFooter className='gap-2 sm:justify-end'>
          <Button
            type='button'
            variant='outline'
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={!canSubmit}
            onClick={() => {
              if (!selected) return
              onConfirm(selected)
            }}
          >
            {loading ? (
              <>
                <Loader2 className='size-4 animate-spin' />
                处理中…
              </>
            ) : (
              confirmText
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
