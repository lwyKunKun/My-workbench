import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  addNoteCollection,
  updateNoteCollection,
} from '@/admin/pw-api/note-collection'
import type { NoteCollectionDetail } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { Textarea } from '@/admin/components/ui/textarea'
import { COLLECTION_COVERS } from './cover-colors'

interface CollectionTarget {
  id: number
  title: string
  description?: string | null
  coverColor?: string | null
}

interface CollectionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** null 表示新建 */
  collection: CollectionTarget | null
  onSaved: (detail: NoteCollectionDetail) => void
}

/** 专栏新建/编辑弹窗:标题、简介与低饱和语义色封面 token */
export function CollectionDialog({
  open,
  onOpenChange,
  collection,
  onSaved,
}: CollectionDialogProps) {
  const queryClient = useQueryClient()
  const editing = collection !== null
  const [title, setTitle] = useState(collection?.title ?? '')
  const [description, setDescription] = useState(collection?.description ?? '')
  const [coverColor, setCoverColor] = useState(
    collection?.coverColor ?? COLLECTION_COVERS[0].id
  )

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        coverColor,
      }
      return editing
        ? updateNoteCollection(collection.id, payload)
        : addNoteCollection(payload)
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(['noteCollection', saved.id], saved)
      void queryClient.invalidateQueries({ queryKey: ['noteCollections'] })
      toast.success(editing ? '专栏已更新' : '专栏已创建')
      onOpenChange(false)
      onSaved(saved)
    },
  })

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || mutation.isPending) return
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[460px]'>
        <DialogHeader>
          <DialogTitle>{editing ? '编辑专栏' : '新建专栏'}</DialogTitle>
          <DialogDescription>
            将一组笔记组织为可排序的体系化合集。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className='space-y-4'>
          <div className='space-y-1.5'>
            <Label htmlFor='collection-title'>专栏标题</Label>
            <Input
              id='collection-title'
              value={title}
              maxLength={120}
              autoFocus
              onChange={(event) => setTitle(event.target.value)}
              placeholder='如：Spring AI 学习路线'
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='collection-description'>专栏简介</Label>
            <Textarea
              id='collection-description'
              rows={3}
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder='一句话说明这个专栏收录什么内容(可选)'
            />
          </div>
          <div className='space-y-2'>
            <Label>封面颜色</Label>
            <div className='grid grid-cols-3 gap-2'>
              {COLLECTION_COVERS.map((cover) => {
                const selected = cover.id === coverColor
                return (
                  <button
                    key={cover.id}
                    type='button'
                    aria-pressed={selected}
                    onClick={() => setCoverColor(cover.id)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors',
                      selected
                        ? 'border-zinc-400 bg-accent text-foreground dark:border-[#4A4A55]'
                        : 'border-border text-muted-foreground hover:border-zinc-300 hover:text-foreground dark:hover:border-[#3A3A42]'
                    )}
                  >
                    <span
                      className='size-4 shrink-0 rounded-full border border-black/10'
                      style={{ backgroundColor: cover.swatch }}
                      aria-hidden='true'
                    />
                    <span className='min-w-0 flex-1 truncate'>{cover.label}</span>
                    {selected && (
                      <Check className='size-3 shrink-0 text-muted-foreground' />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type='submit'
              disabled={!title.trim() || mutation.isPending}
            >
              {mutation.isPending && <Loader2 className='size-4 animate-spin' />}
              {editing ? '保存修改' : '创建专栏'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
