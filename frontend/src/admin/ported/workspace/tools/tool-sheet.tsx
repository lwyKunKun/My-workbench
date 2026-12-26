import type { ReactNode } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/admin/components/ui/sheet'

interface ToolSheetProps {
  open: boolean
  onClose: () => void
  title: string
  description: string
  children: ReactNode
}

/** 工作台右侧滑出抽屉的统一外壳(保留对话上下文) */
export function ToolSheet({
  open,
  onClose,
  title,
  description,
  children,
}: ToolSheetProps) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side='right' className='w-full gap-0 p-0 sm:max-w-md'>
        <SheetHeader className='shrink-0 gap-1 border-b border-border px-4 py-3 pe-10'>
          <SheetTitle className='text-sm text-foreground'>{title}</SheetTitle>
          <SheetDescription className='text-xs text-muted-foreground'>
            {description}
          </SheetDescription>
        </SheetHeader>
        <div className='flex min-h-0 flex-1 flex-col'>{children}</div>
      </SheetContent>
    </Sheet>
  )
}
