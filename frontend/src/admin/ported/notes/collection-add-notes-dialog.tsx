import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { listFlashNoteOptions } from '@/admin/pw-api/flash'
import { addNoteCollectionItems } from '@/admin/pw-api/note-collection'
import type { NoteCollectionDetail, NoteOption } from '@/admin/pw-api/types'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/admin/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'

interface CollectionAddNotesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  collectionId: number
  existingNoteIds: number[]
  onAdded: (detail: NoteCollectionDetail) => void
}

/** 从现有笔记库批量添加笔记到专栏 */
export function CollectionAddNotesDialog({
  open,
  onOpenChange,
  collectionId,
  existingNoteIds,
  onAdded,
}: CollectionAddNotesDialogProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<Map<number, NoteOption>>(
    () => new Map()
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(search.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [search])

  const existing = useMemo(() => new Set(existingNoteIds), [existingNoteIds])

  const optionsQuery = useQuery({
    queryKey: ['flashNoteOptions', 'collection', 30, keyword],
    queryFn: () =>
      listFlashNoteOptions({
        keyword: keyword || undefined,
        limit: 30,
      }),
    enabled: open,
    staleTime: 15_000,
  })

  const items = useMemo(
    () => (optionsQuery.data ?? []).filter((note) => !existing.has(note.id)),
    [optionsQuery.data, existing]
  )

  const addMutation = useMutation({
    mutationFn: () => addNoteCollectionItems(collectionId, [...selected.keys()]),
    onSuccess: (detail) => {
      queryClient.setQueryData(['noteCollection', detail.id], detail)
      void queryClient.invalidateQueries({ queryKey: ['noteCollections'] })
      toast.success('已添加到专栏')
      onOpenChange(false)
      onAdded(detail)
    },
  })

  const toggle = (note: NoteOption) => {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(note.id)) next.delete(note.id)
      else next.set(note.id, note)
      return next
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[520px]'>
        <DialogHeader>
          <DialogTitle>添加笔记到专栏</DialogTitle>
          <DialogDescription>
            按标题搜索现有笔记，可一次选择多篇；已收录的笔记不会重复出现。
          </DialogDescription>
        </DialogHeader>

        <div className='overflow-hidden rounded-lg border border-border'>
          <Command shouldFilter={false} className='bg-transparent'>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder='搜索笔记标题…'
              autoFocus
            />
            <CommandList className='max-h-72'>
              {optionsQuery.isPending ? (
                <div className='flex items-center justify-center gap-2 py-7 text-xs text-muted-foreground'>
                  <Loader2 className='size-3.5 animate-spin' />
                  搜索中…
                </div>
              ) : optionsQuery.isError ? (
                <div className='py-7 text-center text-xs text-muted-foreground'>
                  笔记加载失败，请稍后重试
                </div>
              ) : items.length === 0 ? (
                <div className='py-7 text-center text-xs text-muted-foreground'>
                  {keyword ? '没有匹配的笔记' : '没有可添加的笔记'}
                </div>
              ) : (
                items.map((note) => {
                  const checked = selected.has(note.id)
                  return (
                    <CommandItem
                      key={note.id}
                      value={String(note.id)}
                      onSelect={() => toggle(note)}
                      className='mx-1 gap-2.5 px-2 py-2'
                    >
                      <Checkbox
                        checked={checked}
                        tabIndex={-1}
                        aria-hidden='true'
                        className='pointer-events-none'
                      />
                      <FileText className='size-3.5 shrink-0 text-muted-foreground' />
                      <span className='min-w-0 flex-1 truncate text-sm'>
                        {note.title?.trim() || '未命名笔记'}
                      </span>
                    </CommandItem>
                  )
                })
              )}
            </CommandList>
          </Command>
        </div>

        <DialogFooter className='items-center sm:justify-between'>
          <span className='text-xs text-muted-foreground'>
            已选 {selected.size} 篇
          </span>
          <div className='flex items-center gap-2'>
            <Button
              type='button'
              variant='outline'
              disabled={addMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type='button'
              disabled={selected.size === 0 || addMutation.isPending}
              onClick={() => addMutation.mutate()}
            >
              {addMutation.isPending && (
                <Loader2 className='size-4 animate-spin' />
              )}
              添加 {selected.size > 0 ? `${selected.size} 篇` : '笔记'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
