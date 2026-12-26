import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { addFlashNote, mergeFlashNotes } from '@/admin/pw-api/flash'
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
import { Switch } from '@/admin/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface FlashMergeDialogProps {
  open: boolean
  ids: number[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

/** AI 合并整理弹窗:生成结构化笔记草稿(可改标题/正文),确认后存为「笔记」 */
export function FlashMergeDialog({
  open,
  ids,
  onOpenChange,
  onSaved,
}: FlashMergeDialogProps) {
  // 仅在用户手动修改后覆盖 AI 草稿;未修改时回退展示查询结果
  const [draft, setDraft] = useState<{ title?: string; content?: string }>({})
  const [editing, setEditing] = useState(false)
  // 默认不入库 RAG,需要时手动开启
  const [ragSync, setRagSync] = useState(false)

  // 每次刚打开弹窗时清掉上次会话遗留的手改草稿，避免覆盖本次 AI 结果
  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    if (prevOpenRef.current) return
    prevOpenRef.current = true
    setDraft({})
    setRagSync(false)
  }, [open])

  // gcTime=0:每次打开按所选 ids 重新发起 AI 整理
  const mergeQuery = useQuery({
    queryKey: ['flashMerge', ids],
    queryFn: () => mergeFlashNotes(ids),
    enabled: open && ids.length >= 2,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })

  const title = draft.title ?? mergeQuery.data?.title ?? ''
  const content = draft.content ?? mergeQuery.data?.content ?? ''

  const saveMutation = useMutation({
    mutationFn: addFlashNote,
    onSuccess: () => {
      toast.success('已存为笔记')
      // 回到默认:下次合并仍默认不入库
      setRagSync(false)
      onOpenChange(false)
      onSaved()
    },
  })

  const handleConfirm = () => {
    if (!content.trim()) return
    saveMutation.mutate({
      content,
      title: title.trim() || undefined,
      noteType: 'NOTE',
      source: 'merge',
      ragSync: ragSync ? '1' : '0',
    })
  }

  const loading = mergeQuery.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[760px]'>
        <DialogHeader>
          <DialogTitle>AI 合并整理</DialogTitle>
        </DialogHeader>

        {loading || !mergeQuery.data ? (
          <div className='flex flex-col items-center gap-3 py-16 text-sm text-muted-foreground'>
            {mergeQuery.isError ? (
              <>
                <span className='text-destructive'>
                  合并整理失败,请关闭后重试
                </span>
              </>
            ) : (
              <>
                <Loader2 className='size-5 animate-spin' />
                正在整理 {ids.length} 条闪念…
              </>
            )}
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

            <div className='flex items-center justify-end'>
              <Tooltip>
                <TooltipTrigger asChild>
                  <label className='flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground'>
                    入库 RAG
                    <Switch
                      checked={ragSync}
                      onCheckedChange={setRagSync}
                      aria-label='入库 RAG'
                    />
                  </label>
                </TooltipTrigger>
                <TooltipContent side='top' className='max-w-56'>
                  开启后该笔记同步到「闪念笔记」知识库空间,可被主对话检索
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            disabled={loading || saveMutation.isPending}
            className='h-8 rounded-lg px-3 text-xs'
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={
              loading || !mergeQuery.data || !content.trim() || saveMutation.isPending
            }
            onClick={handleConfirm}
            className='h-8 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {saveMutation.isPending ? '保存中…' : '存为笔记'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
