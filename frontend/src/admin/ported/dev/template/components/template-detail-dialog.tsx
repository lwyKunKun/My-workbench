import { useQuery } from '@tanstack/react-query'
import { Copy, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { getDevTemplate } from '@/admin/pw-api/dev-template'
import { formatDate } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface TemplateDetailDialogProps {
  open: boolean
  /** 模板 ID,打开时拉取详情 */
  templateId: number | null
  onOpenChange: (open: boolean) => void
}

/**
 * 模板详情弹窗:Markdown 渲染预览,支持一键复制 Markdown 源码
 */
export function TemplateDetailDialog({
  open,
  templateId,
  onOpenChange,
}: TemplateDetailDialogProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['devTemplate', templateId],
    queryFn: () => getDevTemplate(templateId!),
    enabled: open && templateId != null,
  })

  const copyContent = async () => {
    if (!data?.content) return
    try {
      await navigator.clipboard.writeText(data.content)
      toast.success('Markdown 已复制到剪贴板')
    } catch {
      toast.error('复制失败,请手动选择文本复制')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle className='text-left'>
            {data?.title ?? '模板详情'}
          </DialogTitle>
          <DialogDescription>
            查看 Markdown 渲染效果,可一键复制源码
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className='flex h-32 items-center justify-center'>
            <Loader2 className='animate-spin' />
          </div>
        ) : data ? (
          <div className='grid gap-4'>
            <div className='flex flex-wrap items-center gap-1.5'>
              <Badge
                variant='outline'
                className={
                  data.status === '1'
                    ? 'text-muted-foreground'
                    : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                }
              >
                {data.status === '1' ? '停用' : '正常'}
              </Badge>
            </div>

            {data.intro && (
              <p className='text-sm text-muted-foreground'>{data.intro}</p>
            )}

            <div className='grid gap-2'>
              <div className='flex items-center justify-between'>
                <span className='text-sm font-medium'>详情(Markdown)</span>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => void copyContent()}
                >
                  <Copy />
                  复制 Markdown
                </Button>
              </div>
              <div className='max-h-[55vh] overflow-y-auto rounded-lg border bg-muted/20 p-4'>
                <MarkdownViewer content={data.content ?? ''} />
              </div>
            </div>

            <p className='text-xs text-muted-foreground'>
              {data.createBy || '-'} 创建于 {formatDate(data.createTime)}
            </p>
          </div>
        ) : (
          <p className='py-8 text-center text-sm text-muted-foreground'>
            模板不存在或已被删除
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
