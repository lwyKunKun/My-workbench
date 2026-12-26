import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { updateFlashNote } from '@/admin/pw-api/flash'
import type { FlashNote, FlashNoteType } from '@/admin/pw-api/types'
import { useNoteLinkAutocomplete } from '@/admin/hooks/use-note-link-autocomplete'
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

interface FlashEditDialogProps {
  note: FlashNote | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

/** 编辑弹窗:标题/正文/类型/入库开关(开关切换由后端驱动建/清文档) */
export function FlashEditDialog({
  note,
  open,
  onOpenChange,
  onSaved,
}: FlashEditDialogProps) {
  // 由父组件以 key={note.id} 重挂载来重置,状态直接从 props 初始化
  const [title, setTitle] = useState(note?.title ?? '')
  const [content, setContent] = useState(note?.content ?? '')
  const [noteType, setNoteType] = useState<FlashNoteType>(note?.noteType ?? 'FLASH')
  // 只有显式开启过才显示为入库;历史空值按默认不入库处理
  const [ragSync, setRagSync] = useState(note?.ragSync === '1')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const wiki = useNoteLinkAutocomplete({
    value: content,
    onValueChange: setContent,
    textareaRef,
    excludeNoteId: note?.id,
  })

  const mutation = useMutation({
    mutationFn: updateFlashNote,
    onSuccess: () => {
      toast.success('已保存')
      onOpenChange(false)
      onSaved()
    },
  })

  const handleSave = () => {
    if (!note?.id || !content.trim()) return
    mutation.mutate({
      id: note.id,
      content: content.trim(),
      title: title.trim() || undefined,
      noteType,
      ragSync: ragSync ? '1' : '0',
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className='sm:max-w-[680px]'
        onPointerDownOutside={(event) => {
          const target = event.target as HTMLElement | null
          if (target?.closest('[data-note-link-popup]')) {
            event.preventDefault()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>编辑记录</DialogTitle>
        </DialogHeader>

        <div className='space-y-3'>
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder='标题(留空自动生成)'
            className='h-9 rounded-lg text-sm'
          />
          <textarea
            ref={textareaRef}
            value={content}
            onChange={wiki.handleChange}
            onKeyDown={(event) => {
              wiki.handleKeyDown(event)
            }}
            onCompositionStart={wiki.handleCompositionStart}
            onCompositionEnd={wiki.handleCompositionEnd}
            onBlur={wiki.handleBlur}
            placeholder='支持 Markdown 语法，输入 [[ 可引用站内笔记'
            rows={10}
            className='max-h-[420px] min-h-[240px] w-full resize-y rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus:border-zinc-400 dark:focus:border-[#3A3A42]'
          />
          <div className='flex items-center justify-between'>
            <div className='flex items-center gap-2'>
              <div className='flex items-center rounded-md border border-border p-0.5'>
                {(['FLASH', 'NOTE'] as FlashNoteType[]).map((type) => (
                  <button
                    key={type}
                    type='button'
                    onClick={() => setNoteType(type)}
                    className={cn(
                      'rounded px-2 py-0.5 text-xs transition-colors',
                      noteType === type
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {type === 'FLASH' ? '⚡ 闪念' : '📄 笔记'}
                  </button>
                ))}
              </div>
            </div>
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
                开启后同步到「闪念笔记」知识库空间;关闭则清理已入库的文档与索引
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {wiki.popup}

        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            className='h-8 rounded-lg px-3 text-xs'
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={!content.trim() || mutation.isPending}
            onClick={handleSave}
            className='h-8 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {mutation.isPending ? '保存中…' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
