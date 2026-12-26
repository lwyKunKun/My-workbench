import type React from 'react'
import { ImagePlus, Loader2, RotateCcw, Sparkles } from 'lucide-react'
import type { ImageTask } from '@/admin/pw-api/imagegen'
import { sizeAspectRatio } from '@/admin/ported/imagegen/lib'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'

/** 灵感胶囊（完整优质提示词，点击填入指令坞） */
export const PROMPT_PRESETS: { label: string; prompt: string }[] = [
  {
    label: '赛博雨夜橘猫',
    prompt: '一只戴墨镜的橘猫坐在霓虹灯牌下，赛博朋克风格，雨夜街道，地面反光，电影感光影，高细节',
  },
  {
    label: '极简建筑光影',
    prompt: '极简主义白色建筑，强烈几何光影，干净的天空，大面积留白，建筑摄影，柔和自然光',
  },
  {
    label: '胶片感日落海边',
    prompt: '胶片颗粒质感的海边日落，暖橙色调，细浪与长曝光，远景人影,35mm 胶片摄影',
  },
  {
    label: '微距机械表芯',
    prompt: '微距拍摄的机械表芯，齿轮与游丝细节，金属冷光与暖金点缀，深色背景，产品级打光',
  },
]

interface CanvasStageProps {
  loading: boolean
  /** 当前批次任务（空数组表示无批次或批次已清空） */
  tasks: ImageTask[]
  onOpen: (task: ImageTask) => void
  onUseAsReference: (task: ImageTask) => void
  onRetry: (task: ImageTask) => void
  onPreset: (prompt: string) => void
}

/**
 * 中央主展示画布：无任务时显示引导与灵感胶囊;
 * 有批次时按张数自适应(1 张居中大图 / 2 张双列 / 3 张以上 2 列网格）。
 */
export function CanvasStage({
  loading,
  tasks,
  onOpen,
  onUseAsReference,
  onRetry,
  onPreset,
}: CanvasStageProps) {
  if (loading) {
    return (
      <div className='flex flex-1 items-center justify-center'>
        <Loader2 className='size-5 animate-spin text-muted-foreground' />
      </div>
    )
  }

  if (tasks.length === 0) {
    return <EmptyStage onPreset={onPreset} />
  }

  if (tasks.length === 1) {
    const task = tasks[0]
    return (
      <div className='flex flex-1 items-center justify-center overflow-y-auto py-2'>
        <div className='flex max-h-full flex-col items-center gap-3'>
          <StageTile
            task={task}
            large
            onOpen={onOpen}
            onUseAsReference={onUseAsReference}
            onRetry={onRetry}
          />
          {task.status === 'success' && task.ossUrl && (
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => onUseAsReference(task)}
            >
              <ImagePlus />
              以此图作为参考图
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className='flex flex-1 items-start justify-center overflow-y-auto py-2'>
      <div
        className={cn(
          'grid w-full max-w-5xl gap-4',
          tasks.length === 2 ? 'sm:grid-cols-2' : 'grid-cols-2'
        )}
      >
        {tasks.map((task) => (
          <StageTile
            key={task.id}
            task={task}
            onOpen={onOpen}
            onUseAsReference={onUseAsReference}
            onRetry={onRetry}
          />
        ))}
      </div>
    </div>
  )
}

/** 画布内单张：成功图（点击预览，悬停快捷用作参考图）/ 进行中占位 / 失败标记 */
function StageTile({
  task,
  large = false,
  onOpen,
  onUseAsReference,
  onRetry,
}: {
  task: ImageTask
  /** 单张大图模式(object-contain,高度受视口约束） */
  large?: boolean
  onOpen: (task: ImageTask) => void
  onUseAsReference: (task: ImageTask) => void
  onRetry: (task: ImageTask) => void
}) {
  const running = task.status === 'pending' || task.status === 'processing'
  const failed = task.status === 'failed'
  const ratio = sizeAspectRatio(task.size)

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border bg-muted/30',
        failed ? 'border-rose-500/40' : 'border-border'
      )}
    >
      <div
        role='button'
        tabIndex={0}
        className='block w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
        onClick={() => onOpen(task)}
        style={
          large
            ? { height: 'min(56vh, 520px)' }
            : { aspectRatio: ratio, maxHeight: '46vh' }
        }
      >
        {task.ossUrl ? (
          <img
            src={task.ossUrl}
            alt={task.prompt}
            className={cn(
              'h-full w-full',
              large ? 'object-contain' : 'object-cover transition-transform duration-300 group-hover:scale-[1.02]'
            )}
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
          </div>
        )}
      </div>

      {task.status === 'success' && task.ossUrl && (
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='absolute top-2 right-2 h-7 bg-background/80 px-2 opacity-0 transition-opacity group-hover:opacity-100'
          onClick={(e: React.MouseEvent) => {
            e.stopPropagation()
            onUseAsReference(task)
          }}
        >
          <ImagePlus className='size-3.5' />
          用作参考图
        </Button>
      )}
      {failed && (
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='absolute top-2 right-2 h-7 bg-background/80 px-2'
          onClick={() => onRetry(task)}
        >
          <RotateCcw className='size-3.5' />
          重试
        </Button>
      )}
    </div>
  )
}

/** 空态：引导文案 + 灵感胶囊 */
function EmptyStage({
  onPreset,
}: {
  onPreset: (prompt: string) => void
}) {
  return (
    <div className='flex flex-1 flex-col items-center justify-center gap-5 py-10 text-center'>
      <div className='flex size-12 items-center justify-center rounded-2xl border border-border bg-card'>
        <Sparkles className='size-5 text-muted-foreground' />
      </div>
      <div className='space-y-1.5'>
        <p className='text-base font-medium'>从一句提示词开始</p>
        <p className='max-w-md text-sm leading-6 text-muted-foreground'>
          在下方指令坞写下画面描述并提交，生成结果会实时呈现在这里；也可以先试试灵感胶囊。
        </p>
      </div>
      <div className='flex max-w-xl flex-wrap items-center justify-center gap-2'>
        {PROMPT_PRESETS.map((preset) => (
          <Button
            key={preset.label}
            type='button'
            variant='outline'
            size='sm'
            className='rounded-full'
            onClick={() => onPreset(preset.prompt)}
          >
            {preset.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
