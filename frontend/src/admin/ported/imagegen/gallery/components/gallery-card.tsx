import type React from 'react'
import { Download, ImagePlus, Loader2, Repeat2, RotateCcw, Trash2 } from 'lucide-react'
import { IMAGE_PROVIDER_NAMES, type ImageTask } from '@/admin/pw-api/imagegen'
import { sizeAspectRatio } from '@/admin/ported/imagegen/lib'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'

interface GalleryCardProps {
  task: ImageTask
  /** 点击成功图打开预览弹窗 */
  onOpen: (task: ImageTask) => void
  /** 做同款：回工作台并回填模型/尺寸/提示词/参考图 */
  onRemake: (task: ImageTask) => void
  /** 设为参考图：回工作台并填入参考图槽 */
  onSetReference: (task: ImageTask) => void
  onRetry: (task: ImageTask) => void
  onDelete: (task: ImageTask) => void
}

/**
 * 画廊卡片（陈列馆风格）:无边框纯图容器 + 极浅 1px 边框;
 * 成功图悬停浮现底部黑色渐变信息遮罩（提示词/厂商·尺寸/快捷操作）;
 * 失败卡内直接展示 rose 标记、截断错误与重试/删除。
 */
export function GalleryCard({
  task,
  onOpen,
  onRemake,
  onSetReference,
  onRetry,
  onDelete,
}: GalleryCardProps) {
  const running = task.status === 'pending' || task.status === 'processing'
  const failed = task.status === 'failed'
  const done = task.status === 'success' && !!task.ossUrl

  const stop = (fn: () => void) => (event: React.MouseEvent) => {
    event.stopPropagation()
    fn()
  }

  const overlayActionClass =
    'flex size-7 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/25'

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border bg-muted/30',
        failed ? 'border-rose-500/40' : 'border-border'
      )}
    >
      <div
        role={done ? 'button' : undefined}
        tabIndex={done ? 0 : undefined}
        className={cn(
          'block w-full outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          done && 'cursor-pointer'
        )}
        onClick={done ? () => onOpen(task) : undefined}
        style={{ aspectRatio: sizeAspectRatio(task.size), maxHeight: '52vh' }}
      >
        {task.ossUrl ? (
          <img
            src={task.ossUrl}
            alt={task.prompt}
            loading='lazy'
            className='h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]'
          />
        ) : running ? (
          <div className='flex h-full w-full flex-col items-center justify-center gap-2'>
            <Loader2 className='size-5 animate-spin text-muted-foreground' />
            <span className='inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] whitespace-nowrap text-amber-700 dark:text-amber-400'>
              <span className='size-1.5 animate-pulse rounded-full bg-amber-500' />
              {task.status === 'pending' ? '排队中' : '生成中'}
            </span>
          </div>
        ) : (
          <div className='flex h-full w-full flex-col items-center justify-center gap-1.5 p-3'>
            <span className='inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 text-[11px] whitespace-nowrap text-rose-700 dark:text-rose-400'>
              <span className='size-1.5 rounded-full bg-rose-500' />
              生成失败
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <p className='line-clamp-2 text-center text-[11px] leading-4 text-muted-foreground'>
                  {task.errorMsg || '未知错误'}
                </p>
              </TooltipTrigger>
              <TooltipContent side='top' className='max-w-72 break-words'>
                {task.errorMsg || '未知错误'}
              </TooltipContent>
            </Tooltip>
            <div className='mt-1 flex items-center gap-1.5'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='h-7 px-2'
                onClick={() => onRetry(task)}
              >
                <RotateCcw className='size-3.5' />
                重试
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='h-7 px-2 text-rose-600 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400'
                onClick={() => onDelete(task)}
              >
                <Trash2 className='size-3.5' />
                删除
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* 悬停信息遮罩（仅成功卡） */}
      {done && (
        <div className='pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-8 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100'>
          <p className='truncate text-xs leading-5 text-white' title={task.prompt}>
            {task.prompt}
          </p>
          <p className='mt-0.5 text-[10px] text-white/70'>
            {IMAGE_PROVIDER_NAMES[task.providerCode] ?? task.providerCode} · {task.size}
          </p>
          <div className='mt-2 flex items-center gap-1.5'>
            <button
              type='button'
              title='做同款（回工作台回填参数）'
              aria-label='做同款'
              className={overlayActionClass}
              onClick={stop(() => onRemake(task))}
            >
              <Repeat2 className='size-3.5' />
            </button>
            <button
              type='button'
              title='设为参考图（回工作台）'
              aria-label='设为参考图'
              className={overlayActionClass}
              onClick={stop(() => onSetReference(task))}
            >
              <ImagePlus className='size-3.5' />
            </button>
            <a
              href={task.ossUrl ?? '#'}
              target='_blank'
              rel='noopener noreferrer'
              title='下载原图'
              aria-label='下载原图'
              className={overlayActionClass}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
            >
              <Download className='size-3.5' />
            </a>
            <button
              type='button'
              title='删除'
              aria-label='删除'
              className={cn(overlayActionClass, 'hover:bg-rose-600/80')}
              onClick={stop(() => onDelete(task))}
            >
              <Trash2 className='size-3.5' />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
