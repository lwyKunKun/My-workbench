import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { getKbDocumentChunks } from '@/admin/pw-api/kb'
import type { KbDocument } from '@/admin/pw-api/types'
import { Badge } from '@/admin/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'

interface ChunkPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 预览目标文档(open 且非空时才拉取) */
  doc: KbDocument | null
}

/**
 * 文档切片预览:展示 vector_store 中的实际切片(chunk_no 数值序/章节路径/正文),
 * 与摄取结果一致,含历史空 chunk_no 的切片(排序按 0 兜底)。
 */
export function ChunkPreviewDialog({
  open,
  onOpenChange,
  doc,
}: ChunkPreviewDialogProps) {
  const chunksQuery = useQuery({
    queryKey: ['kbDocumentChunks', doc?.id],
    queryFn: () => getKbDocumentChunks(doc!.id as number),
    enabled: open && doc?.id != null,
  })
  const chunks = chunksQuery.data ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85vh] overflow-hidden sm:max-w-[820px]'>
        <DialogHeader>
          <DialogTitle className='truncate'>
            切片预览 · {doc?.fileName ?? ''}
          </DialogTitle>
          <DialogDescription>
            展示知识库中该文档的实际切片(含 Contextual 前缀),共{' '}
            {chunks.length} 条。
          </DialogDescription>
        </DialogHeader>

        <div className='max-h-[60vh] overflow-y-auto pr-1'>
          {chunksQuery.isLoading ? (
            <div className='flex h-32 items-center justify-center'>
              <Loader2 className='size-5 animate-spin text-muted-foreground' />
            </div>
          ) : chunksQuery.isError ? (
            <div className='flex h-32 flex-col items-center justify-center gap-2 text-center'>
              <p className='text-sm text-muted-foreground'>切片加载失败</p>
              <button
                type='button'
                className='text-xs text-foreground underline'
                onClick={() => void chunksQuery.refetch()}
              >
                重试
              </button>
            </div>
          ) : chunks.length === 0 ? (
            <p className='py-10 text-center text-sm text-muted-foreground'>
              该文档还没有入库切片(可能尚未摄取完成或已被清空)
            </p>
          ) : (
            <div className='flex flex-col gap-3'>
              {chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className='rounded-lg border border-border bg-muted/20 p-3'
                >
                  <div className='flex items-center gap-2'>
                    <Badge
                      variant='outline'
                      className='rounded-full px-1.5 py-0 font-mono text-[10px] font-normal text-muted-foreground'
                    >
                      #{chunk.chunkNo || '0'}
                    </Badge>
                    <span className='truncate text-xs text-muted-foreground'>
                      {chunk.sectionPath || '正文'}
                    </span>
                  </div>
                  <p className='mt-1.5 line-clamp-6 whitespace-pre-wrap text-xs leading-5 text-foreground'>
                    {chunk.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
