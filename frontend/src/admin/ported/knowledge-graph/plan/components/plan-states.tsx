import { AlertTriangle, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'
import { Skeleton } from '@/admin/components/ui/skeleton'

export function PlanLoadingState() {
  return (
    <div className='rounded-2xl border border-border/80 bg-card p-6'>
      <div className='flex items-center gap-3 text-sm text-muted-foreground'>
        <Loader2 className='size-4 animate-spin' />
        正在加载规划会话…
      </div>
      <div className='mt-5 space-y-3'>
        <Skeleton className='h-4 w-2/5' />
        <Skeleton className='h-20 w-full rounded-xl' />
        <Skeleton className='h-28 w-full rounded-xl' />
      </div>
    </div>
  )
}

export function PlanErrorState({
  title = '规划会话加载失败',
  description,
  onRetry,
  onRestart,
}: {
  title?: string
  description: string
  onRetry?: () => void
  onRestart: () => void
}) {
  return (
    <div className='mx-auto flex min-h-[320px] w-full max-w-xl flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center'>
      <div className='flex size-11 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground'>
        <AlertTriangle className='size-5' />
      </div>
      <div className='space-y-1'>
        <h3 className='text-sm font-semibold'>{title}</h3>
        <p className='text-sm leading-6 text-muted-foreground'>{description}</p>
      </div>
      <div className='mt-1 flex items-center gap-2'>
        {onRetry && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='gap-1.5'
            onClick={onRetry}
          >
            <RefreshCw className='size-3.5' />
            重试
          </Button>
        )}
        <Button type='button' size='sm' className='gap-1.5' onClick={onRestart}>
          <Sparkles className='size-3.5' />
          开始新的规划
        </Button>
      </div>
    </div>
  )
}
