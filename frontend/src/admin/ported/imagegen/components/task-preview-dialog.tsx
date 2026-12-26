import { Copy, Download, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { IMAGE_PROVIDER_NAMES, type ImageTask } from '@/admin/pw-api/imagegen'
import { formatTaskTime } from '@/admin/ported/imagegen/lib'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'

interface TaskPreviewDialogProps {
  task: ImageTask | null
  onClose: () => void
  onRegenerate: (task: ImageTask) => void
  onDelete: (task: ImageTask) => void
}

/** 生成详情弹窗:大图 + 完整提示词/参数/错误 + 下载/复制/重新生成/删除 */
export function TaskPreviewDialog({
  task,
  onClose,
  onRegenerate,
  onDelete,
}: TaskPreviewDialogProps) {
  const copyPrompt = () => {
    if (!task) return
    void navigator.clipboard
      .writeText(task.prompt)
      .then(() => toast.success('提示词已复制'))
      .catch(() => toast.error('复制失败'))
  }

  return (
    <Dialog open={task != null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[880px]'>
        <DialogHeader>
          <DialogTitle>生成详情</DialogTitle>
        </DialogHeader>

        {task && (
          <div className='grid gap-4'>
            <div className='flex justify-center rounded-xl border border-border bg-muted/30 p-2'>
              {task.ossUrl ? (
                <img
                  src={task.ossUrl}
                  alt={task.prompt}
                  className='max-h-[56vh] w-auto rounded-lg object-contain'
                />
              ) : (
                <div className='flex h-56 w-full items-center justify-center text-sm text-muted-foreground'>
                  图片不可用
                </div>
              )}
            </div>

            <div className='grid gap-2'>
              <div>
                <p className='text-xs text-muted-foreground'>提示词</p>
                <p className='mt-1 text-sm leading-6 whitespace-pre-wrap'>
                  {task.prompt}
                </p>
              </div>
              {task.errorMsg && (
                <p className='rounded-md border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs leading-5 break-words text-rose-700 dark:text-rose-400'>
                  {task.errorMsg}
                </p>
              )}
              <div className='flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground'>
                <span>
                  供应商:{IMAGE_PROVIDER_NAMES[task.providerCode] ?? task.providerCode}
                </span>
                <span>模型:{task.modelKey}</span>
                <span>尺寸:{task.size || '-'}</span>
                <span>批次:{task.batchNo.slice(0, 8)}</span>
                {task.elapsedMs != null && (
                  <span>耗时:{(task.elapsedMs / 1000).toFixed(1)}s</span>
                )}
                <span>{formatTaskTime(task.createTime)}</span>
              </div>
            </div>

            <div className='flex flex-wrap justify-end gap-2'>
              <Button variant='outline' size='sm' onClick={copyPrompt}>
                <Copy />
                复制提示词
              </Button>
              {task.ossUrl && (
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => window.open(task.ossUrl, '_blank', 'noopener')}
                >
                  <Download />
                  下载原图
                </Button>
              )}
              <Button variant='outline' size='sm' onClick={() => onRegenerate(task)}>
                <RotateCcw />
                重新生成
              </Button>
              <Button
                variant='outline'
                size='sm'
                className='text-rose-600 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400'
                onClick={() => onDelete(task)}
              >
                <Trash2 />
                删除
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
