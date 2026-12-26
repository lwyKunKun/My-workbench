import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { organizeFlashNote, updateFlashNote } from '@/admin/pw-api/flash'
import type { FlashNote } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface FlashOrganizeDialogProps {
  open: boolean
  note: FlashNote | null
  onOpenChange: (open: boolean) => void
  onSaved: (updated: FlashNote) => void
}

/** 单篇笔记 AI 整理:打开即生成草稿,确认后覆盖原笔记 */
export function FlashOrganizeDialog({
  open,
  note,
  onOpenChange,
  onSaved,
}: FlashOrganizeDialogProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<{ title?: string; content?: string }>({})
  const [editing, setEditing] = useState(false)

  const organizeQuery = useQuery({
    queryKey: ['flashOrganize', note?.id],
    queryFn: () => organizeFlashNote(note?.id as number),
    enabled: open && note?.id != null,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const title = draft.title ?? organizeQuery.data?.title ?? ''
  const content = draft.content ?? organizeQuery.data?.content ?? ''

  const saveMutation = useMutation({
    mutationFn: (payload: { id: number; title: string; content: string }) =>
      updateFlashNote({
        id: payload.id,
        title: payload.title.trim() || undefined,
        content: payload.content,
      }),
    onSuccess: (updated) => {
      toast.success('笔记已整理保存')
      if (updated?.id != null) {
        queryClient.setQueryData(['flashNote', updated.id], updated)
      }
      void queryClient.invalidateQueries({ queryKey: ['flashNotes'] })
      void queryClient.invalidateQueries({ queryKey: ['flashTags'] })
      onSaved(updated)
      onOpenChange(false)
    },
  })

  const handleConfirm = () => {
    if (note?.id == null || !content.trim() || saveMutation.isPending) return
    saveMutation.mutate({
      id: note.id,
      title,
      content,
    })
  }

  const loading = organizeQuery.isPending || organizeQuery.isFetching
  const errorMessage =
    organizeQuery.error instanceof Error
      ? organizeQuery.error.message
      : '整理失败,请稍后重试'

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !saveMutation.isPending && onOpenChange(next)}
    >
      <DialogContent className='sm:max-w-[760px]'>
        <DialogHeader>
          <DialogTitle>AI 整理笔记</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className='flex flex-col items-center gap-3 py-16 text-sm text-muted-foreground'>
            <Loader2 className='size-5 animate-spin' />
            正在整理笔记…
          </div>
        ) : organizeQuery.isError ? (
          <div className='flex flex-col items-center gap-3 py-16 text-sm'>
            <span className='text-destructive'>{errorMessage}</span>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='h-8 gap-1.5 rounded-lg px-3 text-xs'
              onClick={() => void organizeQuery.refetch()}
            >
              <RotateCcw className='size-3.5' />
              重试
            </Button>
          </div>
        ) : (
          <div className='space-y-3'>
            <Input
              value={title}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, title: event.target.value }))
              }
              placeholder='笔记标题'
              className='h-9 rounded-lg text-sm'
            />

            <div className='flex items-center justify-end gap-1 text-xs'>
              {(['预览', '编辑'] as const).map((label) => {
                const active =
                  (label === '预览' && !editing) || (label === '编辑' && editing)
                return (
                  <button
                    key={label}
                    type='button'
                    onClick={() => setEditing(label === '编辑')}
                    className={cn(
                      'rounded-md px-2 py-1 transition-colors',
                      active
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            {editing ? (
              <textarea
                value={content}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, content: event.target.value }))
                }
                rows={12}
                className='max-h-[440px] min-h-[280px] w-full resize-y rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm leading-6 outline-none transition-colors focus:border-zinc-400 dark:focus:border-[#3A3A42]'
              />
            ) : (
              <div className='max-h-[440px] min-h-[200px] overflow-y-auto rounded-lg border border-border px-4 py-3'>
                <MarkdownViewer content={content} className='text-sm' />
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            disabled={saveMutation.isPending}
            className='h-8 rounded-lg px-3 text-xs'
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={
              loading ||
              organizeQuery.isError ||
              !content.trim() ||
              saveMutation.isPending
            }
            onClick={handleConfirm}
            className='h-8 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {saveMutation.isPending ? '保存中…' : '覆盖原笔记'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
