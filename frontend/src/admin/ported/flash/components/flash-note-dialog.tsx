import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@/admin/compat/router'
import {
  Check,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  getFlashNote,
  parseFlashLinkPreviews,
  updateFlashNote,
} from '@/admin/pw-api/flash'
import type { FlashNote } from '@/admin/pw-api/types'
import type { NoteReaderCollectionContext } from '@/admin/ported/notes/types'
import { useNoteLinkAutocomplete } from '@/admin/hooks/use-note-link-autocomplete'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'
import { NoteMarkdown } from '@/admin/components/note-markdown'
import { formatFlashTime, ragStatusMeta, splitTags } from '../lib'

interface FlashNoteDialogProps {
  note?: FlashNote | null
  /** URL 驱动时只传 id,由弹窗自行拉取详情(后端不存在时 data=null) */
  noteId?: number | null
  open: boolean
  /** URL 携带 edit=1 时直接进入编辑态 */
  initialEditing?: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
  onDelete: (note: FlashNote) => void
  onTagClick?: (tag: string) => void
  onOrganize?: (note: FlashNote) => void
  /** 点击双链/反向链接切换目标笔记(不传则跳转 /notes?note=) */
  onOpenNote?: (noteId: number) => void
  /** 从专栏进入阅读时的上下文(目录条与上一章/下一章) */
  collectionContext?: NoteReaderCollectionContext
}

/**
 * 笔记(NOTE)阅读/编辑弹窗:宽幅居中、单栏 Markdown,顶部展示时间/标签/RAG 状态;
 * 「编辑」后原地切换为 Markdown 编辑器(支持 [[ 双链补全),阅读态底部展示反向链接。
 */
export function FlashNoteDialog({
  note,
  noteId,
  open,
  initialEditing = false,
  onOpenChange,
  onSaved,
  onDelete,
  onTagClick,
  onOrganize,
  onOpenNote,
  collectionContext,
}: FlashNoteDialogProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const targetId = note?.id ?? noteId ?? null
  const [editing, setEditing] = useState(initialEditing)
  const [draft, setDraft] = useState('')
  const [backlinksOpen, setBacklinksOpen] = useState(true)
  const [tocOpen, setTocOpen] = useState(false)
  const draftRef = useRef<HTMLTextAreaElement>(null)

  // 入库同步中轮询状态,顶栏 RAG 状态保持最新
  const noteQuery = useQuery({
    queryKey: ['flashNote', targetId],
    queryFn: () => getFlashNote(targetId as number),
    enabled: open && targetId != null,
    initialData: note ?? undefined,
    refetchInterval: (query) => {
      const data = query.state.data
      return data?.ragSync === '1' &&
        (data.ragStatus === 'pending' || data.ragStatus === 'processing')
        ? 3000
        : false
    },
  })

  // 接口明确返回 null 时视为已删除,不能回退到列表里的旧对象
  const current = noteQuery.data === undefined ? (note ?? null) : noteQuery.data
  const currentId = current?.id ?? targetId
  const loading = targetId != null && noteQuery.isPending && !current

  const wiki = useNoteLinkAutocomplete({
    value: draft,
    onValueChange: setDraft,
    textareaRef: draftRef,
    excludeNoteId: currentId ?? undefined,
  })

  const saveMutation = useMutation({
    mutationFn: (content: string) =>
      // 保留已有标题(自定义标题不被覆盖),标签由后端按新正文重新提取
      updateFlashNote({
        id: currentId ?? undefined,
        content,
        title: current?.title,
      }),
    onSuccess: (updated) => {
      if (updated?.id != null) {
        queryClient.setQueryData(['flashNote', updated.id], updated)
      }
      toast.success('已保存')
      setEditing(false)
      onSaved()
    },
  })

  const handleOpenOther = (nextNoteId: number) => {
    if (onOpenNote) {
      onOpenNote(nextNoteId)
      return
    }
    void navigate({ to: '/notes', search: { note: nextNoteId } })
  }

  const enterEdit = () => {
    if (!current) return
    setDraft(current.content)
    setEditing(true)
  }

  const cancelEdit = () => {
    wiki.close()
    setEditing(false)
    setDraft('')
  }

  const handleSave = () => {
    const content = draft.trim()
    if (!content || currentId == null || saveMutation.isPending) return
    saveMutation.mutate(content)
  }

  const handleCopy = async () => {
    if (!current) return
    try {
      await navigator.clipboard.writeText(editing ? draft : current.content)
      toast.success('已复制 Markdown')
    } catch {
      toast.error('复制失败,请手动选择文本')
    }
  }

  const handleDelete = () => {
    if (!current) return
    onOpenChange(false)
    onDelete(current)
  }

  const tags = current ? splitTags(current.tags) : []
  const linkPreviews = current ? parseFlashLinkPreviews(current.linkPreviews) : {}
  const rag = current ? ragStatusMeta(current) : null
  const backlinks = current?.backlinks ?? []
  const prevChapter =
    collectionContext && collectionContext.currentIndex > 0
      ? collectionContext.chapters[collectionContext.currentIndex - 1]
      : null
  const nextChapter =
    collectionContext &&
    collectionContext.currentIndex < collectionContext.chapters.length - 1
      ? collectionContext.chapters[collectionContext.currentIndex + 1]
      : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onPointerDownOutside={(event) => {
          const target = event.target as HTMLElement | null
          if (target?.closest('[data-note-link-popup]')) {
            event.preventDefault()
          }
        }}
        className='flex max-h-[85vh] w-[92vw] max-w-[840px] flex-col gap-0 overflow-hidden rounded-xl border-border bg-white p-0 shadow-xl sm:max-w-[840px] dark:bg-[#16161A]'
      >
        <DialogTitle className='sr-only'>笔记详情</DialogTitle>
        <DialogDescription className='sr-only'>
          查看与编辑笔记全文,按 Esc 关闭
        </DialogDescription>

        {!current ? (
          <div className='flex min-h-[320px] flex-1 flex-col items-center justify-center gap-4 px-6 text-center'>
            {loading ? (
              <>
                <Loader2 className='size-5 animate-spin text-muted-foreground' />
                <p className='text-sm text-muted-foreground'>正在读取笔记…</p>
              </>
            ) : (
              <>
                <p className='text-sm text-muted-foreground'>
                  笔记不存在或已被删除
                </p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => onOpenChange(false)}
                >
                  关闭
                </Button>
              </>
            )}
          </div>
        ) : (
          <>
            {/* 顶部元数据与操作栏 */}
            <header className='flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-3.5'>
              <div className='min-w-0 space-y-1.5'>
                <div className='flex flex-wrap items-center gap-x-2.5 gap-y-1'>
                  <time className='font-mono text-xs text-zinc-400'>
                    {formatFlashTime(current.createTime)}
                  </time>
                  {rag && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className='inline-flex cursor-default items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground'>
                          <span
                            className={cn('size-1.5 rounded-full', rag.dotClassName)}
                          />
                          {rag.text}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side='bottom' className='max-w-64 break-words'>
                        {rag.label}
                      </TooltipContent>
                    </Tooltip>
                  )}
                  {current.source === 'chat' && (
                    <span className='rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                      来自对话
                    </span>
                  )}
                </div>
                {tags.length > 0 && (
                  <div className='flex flex-wrap items-center gap-1.5'>
                    {tags.map((tag) =>
                      onTagClick ? (
                        <button
                          key={tag}
                          type='button'
                          onClick={() => {
                            onOpenChange(false)
                            onTagClick(tag)
                          }}
                          className='rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-zinc-400 hover:text-foreground dark:hover:border-[#4A4A55]'
                        >
                          #{tag}
                        </button>
                      ) : (
                        <span
                          key={tag}
                          className='rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground'
                        >
                          #{tag}
                        </span>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className='flex shrink-0 items-center gap-1'>
                {editing ? (
                  <>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      onClick={cancelEdit}
                      disabled={saveMutation.isPending}
                      className='h-8 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none'
                    >
                      取消
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      onClick={handleSave}
                      disabled={!draft.trim() || saveMutation.isPending}
                      className='h-8 gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                    >
                      {saveMutation.isPending ? (
                        <Loader2 className='size-3.5 animate-spin' />
                      ) : (
                        <Check className='size-3.5' strokeWidth={1.75} />
                      )}
                      {saveMutation.isPending ? '保存中…' : '完成保存'}
                    </Button>
                  </>
                ) : (
                  <>
                    {current.noteType === 'NOTE' && onOrganize && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        onClick={() => onOrganize(current)}
                        className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none'
                      >
                        <Sparkles className='size-3.5' strokeWidth={1.75} />
                        整理
                      </Button>
                    )}
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      onClick={enterEdit}
                      className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none'
                    >
                      <Pencil className='size-3.5' strokeWidth={1.75} />
                      编辑
                    </Button>
                  </>
                )}
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={() => void handleCopy()}
                  className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none'
                >
                  <Copy className='size-3.5' strokeWidth={1.75} />
                  复制 Markdown
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={handleDelete}
                  className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground shadow-none hover:text-destructive'
                >
                  <Trash2 className='size-3.5' strokeWidth={1.75} />
                  删除
                </Button>
                <DialogClose asChild>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    aria-label='关闭(Esc)'
                    title='关闭(Esc)'
                    className='size-8 rounded-lg text-muted-foreground shadow-none'
                  >
                    <X className='size-4' strokeWidth={1.75} />
                  </Button>
                </DialogClose>
              </div>
            </header>

            {collectionContext && (
              <div className='flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/20 px-6 py-2'>
                <div className='flex min-w-0 items-center gap-2 text-xs'>
                  <span className='truncate font-medium text-foreground'>
                    {collectionContext.collectionTitle}
                  </span>
                  <span className='shrink-0 text-muted-foreground'>
                    第 {collectionContext.currentIndex + 1} /{' '}
                    {collectionContext.chapters.length} 章
                  </span>
                </div>
                <Popover open={tocOpen} onOpenChange={setTocOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-7 shrink-0 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none'
                    >
                      目录
                      <ChevronDown
                        className={cn(
                          'size-3.5 transition-transform',
                          tocOpen && 'rotate-180'
                        )}
                      />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align='end' className='w-80 p-1.5'>
                    <p className='px-2 py-1 text-[11px] text-muted-foreground'>
                      专栏目录
                    </p>
                    <div className='max-h-72 space-y-0.5 overflow-y-auto'>
                      {collectionContext.chapters.map((chapter, index) => {
                        const active = index === collectionContext.currentIndex
                        return (
                          <button
                            key={chapter.itemId}
                            type='button'
                            onClick={() => {
                              setTocOpen(false)
                              collectionContext.onNavigate(chapter.noteId)
                            }}
                            className={cn(
                              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                              active
                                ? 'bg-accent text-accent-foreground'
                                : 'text-foreground hover:bg-accent/60'
                            )}
                          >
                            <span className='w-6 shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums'>
                              {String(index + 1).padStart(2, '0')}
                            </span>
                            <span className='min-w-0 flex-1 truncate'>
                              {chapterDisplayTitle(chapter)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            )}

            {/* 正文:阅读态单栏 Markdown + 反向链接 / 编辑态宽幅 Markdown 编辑器 */}
            {editing ? (
              <div className='flex min-h-0 flex-1 flex-col px-8 py-5'>
                <textarea
                  ref={draftRef}
                  value={draft}
                  onChange={wiki.handleChange}
                  onKeyDown={(event) => {
                    wiki.handleKeyDown(event)
                  }}
                  onCompositionStart={wiki.handleCompositionStart}
                  onCompositionEnd={wiki.handleCompositionEnd}
                  onBlur={wiki.handleBlur}
                  placeholder='支持 Markdown 语法；输入 [[ 可引用站内笔记；#标签 将在保存后自动重新提取'
                  autoFocus
                  className='mx-auto min-h-[280px] w-full max-w-[760px] flex-1 resize-none bg-transparent font-mono text-[13.5px] leading-7 outline-none placeholder:text-muted-foreground'
                />
                <p className='mx-auto mt-2 w-full max-w-[760px] text-[11px] text-muted-foreground'>
                  保存后自动重新提取 #标签并更新双链引用;已入库记录会触发 RAG 重新同步
                </p>
              </div>
            ) : (
              <div className='min-h-0 flex-1 overflow-y-auto'>
                <div className='mx-auto w-full max-w-[760px] px-8 py-6'>
                  <NoteMarkdown
                    content={current.content}
                    linkPreviews={linkPreviews}
                    onOpenNote={handleOpenOther}
                    className='text-sm'
                  />

                  <section className='mt-8 border-t border-border pt-4'>
                    <button
                      type='button'
                      onClick={() => setBacklinksOpen((value) => !value)}
                      aria-expanded={backlinksOpen}
                      className='flex w-full items-center justify-between gap-2 rounded-md text-left text-xs text-muted-foreground transition-colors hover:text-foreground'
                    >
                      <span className='flex items-center gap-1.5'>
                        <Link2 className='size-3.5' strokeWidth={1.75} />
                        反向链接
                        <span className='rounded-full border border-border px-1.5 py-0 text-[10px] tabular-nums'>
                          {backlinks.length}
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          'size-3.5 transition-transform',
                          backlinksOpen && 'rotate-180'
                        )}
                      />
                    </button>
                    {backlinksOpen &&
                      (backlinks.length > 0 ? (
                        <ul className='mt-2 space-y-0.5'>
                          {backlinks.map((backlink) => (
                            <li key={backlink.id}>
                              <button
                                type='button'
                                onClick={() => handleOpenOther(backlink.id)}
                                className='flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-accent'
                              >
                                <span className='min-w-0 truncate'>
                                  {backlink.title?.trim() || '未命名笔记'}
                                </span>
                                <span className='shrink-0 font-mono text-[11px] text-muted-foreground'>
                                  {formatFlashTime(backlink.updateTime)}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className='mt-2 px-2 text-xs text-muted-foreground'>
                          还没有其他笔记引用这篇笔记
                        </p>
                      ))}
                  </section>

                  {collectionContext && (prevChapter || nextChapter) && (
                    <nav className='mt-6 grid grid-cols-2 gap-3 border-t border-border pt-4'>
                      {prevChapter ? (
                        <button
                          type='button'
                          onClick={() =>
                            collectionContext.onNavigate(prevChapter.noteId)
                          }
                          className='min-w-0 rounded-lg border border-border px-3 py-2 text-left transition-colors hover:border-zinc-400 hover:bg-accent/50 dark:hover:border-[#3A3A42]'
                        >
                          <span className='block text-[11px] text-muted-foreground'>
                            上一章
                          </span>
                          <span className='mt-0.5 block truncate text-sm text-foreground'>
                            {chapterDisplayTitle(prevChapter)}
                          </span>
                        </button>
                      ) : (
                        <span aria-hidden='true' />
                      )}
                      {nextChapter ? (
                        <button
                          type='button'
                          onClick={() =>
                            collectionContext.onNavigate(nextChapter.noteId)
                          }
                          className='min-w-0 rounded-lg border border-border px-3 py-2 text-right transition-colors hover:border-zinc-400 hover:bg-accent/50 dark:hover:border-[#3A3A42]'
                        >
                          <span className='block text-[11px] text-muted-foreground'>
                            下一章
                          </span>
                          <span className='mt-0.5 block truncate text-sm text-foreground'>
                            {chapterDisplayTitle(nextChapter)}
                          </span>
                        </button>
                      ) : (
                        <span aria-hidden='true' />
                      )}
                    </nav>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        {wiki.popup}
      </DialogContent>
    </Dialog>
  )
}

function chapterDisplayTitle(chapter: {
  chapterTitle?: string | null
  noteTitle?: string | null
}): string {
  return (
    chapter.chapterTitle?.trim() ||
    chapter.noteTitle?.trim() ||
    '未命名笔记'
  )
}
