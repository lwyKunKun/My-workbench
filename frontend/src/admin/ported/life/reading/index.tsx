import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  listBooks,
  readBookContent,
  updateBookProgress,
  type Book,
} from '@/admin/pw-api/life'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Badge } from '@/admin/components/ui/badge'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/admin/components/ui/dialog'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

const GROUPS: { key: 'reading' | 'want' | 'done'; label: string; badge?: string }[] = [
  { key: 'reading', label: '在读', badge: 'default' },
  { key: 'want', label: '想读', badge: 'secondary' },
  { key: 'done', label: '已读完', badge: 'outline' },
]

/** 阅读书架（真源：Obsidian 05-Bookshelf 书条目 md，进度写回 frontmatter） */
export function ReadingPage() {
  const queryClient = useQueryClient()
  const [openBook, setOpenBook] = useState<Book | null>(null)
  const [progressInput, setProgressInput] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['lifeBooks'],
    queryFn: listBooks,
  })

  const contentQuery = useQuery({
    queryKey: ['lifeBookContent', openBook?.path],
    queryFn: () => readBookContent(openBook!.path),
    enabled: !!openBook,
  })

  const progressMutation = useMutation({
    mutationFn: (vars: { path: string; currentPage: number }) =>
      updateBookProgress(vars.path, vars.currentPage),
    onSuccess: (book) => {
      toast.success(`《${book.title}》进度已更新到第 ${book.currentPage} 页`)
      void queryClient.invalidateQueries({ queryKey: ['lifeBooks'] })
      setOpenBook(book)
    },
  })

  const groups = data?.groups
  const counts = data?.counts
  const total = counts?.total ?? 0

  const openDetail = (book: Book) => {
    setOpenBook(book)
    setProgressInput(String(book.currentPage || 0))
  }

  const currentBody = useMemo(
    () => contentQuery.data?.body ?? '',
    [contentQuery.data]
  )

  return (
    <PageShell
      title='阅读'
      description={`书架与阅读进度（真源：Obsidian 书架目录 · 共 ${total} 本）`}
    >
      {isLoading ? (
        <div className='flex items-center gap-2 py-12 text-muted-foreground'>
          <Loader2 className='size-4 animate-spin' /> 加载中…
        </div>
      ) : (
        <div className='grid gap-6 lg:grid-cols-3'>
          {GROUPS.map(({ key, label, badge }) => {
            const list = groups?.[key] ?? []
            return (
              <section key={key} className='space-y-3'>
                <header className='flex items-center gap-2'>
                  <Badge variant={badge as 'default' | 'secondary' | 'outline'}>
                    {label}
                  </Badge>
                  <span className='text-sm text-muted-foreground'>{list.length} 本</span>
                </header>
                {list.length === 0 && (
                  <p className='rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground'>
                    暂无
                  </p>
                )}
                <div className='space-y-2'>
                  {list.map((book) => (
                    <button
                      key={book.path}
                      type='button'
                      onClick={() => openDetail(book)}
                      className='group w-full rounded-lg border p-3 text-start transition hover:border-primary/40 hover:bg-accent/40'
                    >
                      <div className='flex items-start justify-between gap-2'>
                        <div className='min-w-0'>
                          <p className='truncate text-sm font-medium group-hover:underline'>
                            {book.title}
                          </p>
                          <p className='truncate text-xs text-muted-foreground'>
                            {book.author || '未知作者'}
                          </p>
                        </div>
                        <BookOpen className='size-4 shrink-0 text-muted-foreground' />
                      </div>
                      {book.totalPage > 0 && (
                        <div className='mt-2'>
                          <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                            <div
                              className='h-full rounded-full bg-primary'
                              style={{ width: `${book.percent}%` }}
                            />
                          </div>
                          <p className='mt-1 text-[11px] text-muted-foreground'>
                            {book.currentPage}/{book.totalPage} 页 · {book.percent}%
                          </p>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* 书详情 / 继续阅读 */}
      <Dialog open={!!openBook} onOpenChange={(o) => !o && setOpenBook(null)}>
        <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-3xl'>
          <DialogHeader>
            <DialogTitle>{openBook?.title}</DialogTitle>
            <DialogDescription>
              {openBook?.author || '未知作者'}
              {openBook && openBook.totalPage > 0 && (
                <> · {openBook.currentPage}/{openBook.totalPage} 页 · {openBook.percent}%</>
              )}
            </DialogDescription>
          </DialogHeader>

          {openBook && openBook.totalPage > 0 && (
            <div className='flex items-center gap-2'>
              <Input
                type='number'
                min={0}
                max={openBook.totalPage}
                value={progressInput}
                onChange={(e) => setProgressInput(e.target.value)}
                className='w-28'
                aria-label='当前页码'
              />
              <span className='text-sm text-muted-foreground'>/ {openBook.totalPage} 页</span>
              <Button
                size='sm'
                disabled={progressMutation.isPending}
                onClick={() => {
                  const page = parseInt(progressInput, 10)
                  if (Number.isNaN(page) || page < 0) {
                    toast.error('请输入有效页码')
                    return
                  }
                  progressMutation.mutate({ path: openBook.path, currentPage: page })
                }}
              >
                {progressMutation.isPending ? '保存中…' : '更新进度'}
              </Button>
            </div>
          )}

          <div className='max-h-[55svh] overflow-y-auto rounded-md border p-3 text-sm'>
            {contentQuery.isLoading ? (
              <p className='flex items-center gap-2 text-muted-foreground'>
                <Loader2 className='size-4 animate-spin' /> 加载正文…
              </p>
            ) : currentBody ? (
              <MarkdownViewer content={currentBody} />
            ) : (
              <p className='text-muted-foreground'>无正文内容</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
