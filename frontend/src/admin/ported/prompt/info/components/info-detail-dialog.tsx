import { useQuery } from '@tanstack/react-query'
import { Copy, ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { getPrompt } from '@/admin/pw-api/prompt'
import {
  formatDate,
  promptSourceText,
  promptTypeText,
  statusText,
} from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'

interface InfoDetailDialogProps {
  open: boolean
  /** 提示词 ID,打开时拉取详情(含 images/links) */
  promptId: number | null
  onOpenChange: (open: boolean) => void
}

/**
 * 提示词详情弹窗:只读展示完整内容,支持一键复制提示词正文
 */
export function InfoDetailDialog({
  open,
  promptId,
  onOpenChange,
}: InfoDetailDialogProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['prompt', promptId],
    queryFn: () => getPrompt(promptId!),
    enabled: open && promptId != null,
  })

  const copyContent = async () => {
    if (!data?.content) return
    try {
      await navigator.clipboard.writeText(data.content)
      toast.success('提示词已复制到剪贴板')
    } catch {
      toast.error('复制失败,请手动选择文本复制')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle className='text-left'>
            {data?.title ?? '提示词详情'}
          </DialogTitle>
          <DialogDescription>
            查看提示词完整内容,可一键复制正文
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className='flex h-32 items-center justify-center'>
            <Loader2 className='animate-spin' />
          </div>
        ) : data ? (
          <div className='grid gap-4'>
            <div className='flex flex-wrap items-center gap-1.5'>
              {data.categoryName && (
                <Badge variant='secondary'>{data.categoryName}</Badge>
              )}
              <Badge variant='outline'>
                {promptTypeText[data.promptType ?? 'text']}
              </Badge>
              <Badge variant='outline' className='text-muted-foreground'>
                {promptSourceText[data.source ?? 'original']}
              </Badge>
              <Badge
                variant='outline'
                className={
                  data.isPublic === '1'
                    ? 'border-border bg-muted text-muted-foreground'
                    : 'text-muted-foreground'
                }
              >
                {data.isPublic === '1' ? '公开' : '私有'}
              </Badge>
              <Badge
                variant='outline'
                className={
                  data.status === '1'
                    ? 'text-muted-foreground'
                    : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                }
              >
                {statusText[data.status ?? '0']}
              </Badge>
            </div>

            {data.description && (
              <p className='text-sm text-muted-foreground'>
                {data.description}
              </p>
            )}

            <div className='grid gap-2'>
              <div className='flex items-center justify-between'>
                <span className='text-sm font-medium'>提示词内容</span>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => void copyContent()}
                >
                  <Copy />
                  复制提示词
                </Button>
              </div>
              <div className='rounded-lg border bg-muted/50 p-3 text-sm break-words whitespace-pre-wrap'>
                {data.content}
              </div>
            </div>

            {data.negativeContent && (
              <div className='grid gap-2'>
                <span className='text-sm font-medium'>负向提示词</span>
                <div className='rounded-lg border bg-muted/50 p-3 text-sm break-words whitespace-pre-wrap'>
                  {data.negativeContent}
                </div>
              </div>
            )}

            {!!data.images?.length && (
              <div className='grid gap-2'>
                <span className='text-sm font-medium'>参考图片</span>
                <div className='flex flex-wrap gap-2'>
                  {data.images.map((img, idx) => (
                    <a
                      key={`${img.imageUrl}-${idx}`}
                      href={img.imageUrl}
                      target='_blank'
                      rel='noopener'
                      title={img.imageName ?? '查看原图'}
                    >
                      <img
                        src={img.imageUrl}
                        alt={img.imageName ?? '提示词图片'}
                        className='size-20 rounded border object-cover'
                        loading='lazy'
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {!!data.links?.length && (
              <div className='grid gap-2'>
                <span className='text-sm font-medium'>关联链接</span>
                <div className='grid gap-1.5'>
                  {data.links.map((link, idx) => (
                    <a
                      key={`${link.url}-${idx}`}
                      href={link.url}
                      target='_blank'
                      rel='noopener'
                      className='group flex items-baseline gap-2 text-sm'
                    >
                      <span className='group-hover:underline'>
                        {link.title}
                      </span>
                      <span className='truncate text-xs text-muted-foreground'>
                        {link.url}
                      </span>
                      <ExternalLink className='size-3.5 shrink-0 text-muted-foreground' />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <p className='text-xs text-muted-foreground'>
              {data.createBy || '-'} 创建于 {formatDate(data.createTime)}
            </p>
          </div>
        ) : (
          <p className='py-8 text-center text-sm text-muted-foreground'>
            提示词不存在或已被删除
          </p>
        )}

        <div className='flex justify-end gap-2'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
