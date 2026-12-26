import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import {
  addGitHubRepo,
  fetchGitHubRepoPreview,
  getGitHubRepo,
  updateGitHubRepo,
} from '@/admin/pw-api/github-repo'
import type { GitHubRepo } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import { Switch } from '@/admin/components/ui/switch'
import { Textarea } from '@/admin/components/ui/textarea'

interface GitHubRepoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑时传仓库 id;新增传 null */
  repoId: number | null
}

const schema = z.object({
  repoUrl: z.string().min(1, '请输入仓库地址').max(500, '地址过长'),
  title: z.string().min(1, '请输入显示名称').max(200, '名称过长'),
  description: z.string().max(1000, '简介过长').optional(),
  language: z.string().max(50, '主语言过长').optional(),
  stars: z.number().int('Star 数须为整数').min(0, '不能为负数'),
  tags: z.string().max(500, '标签过长').optional(),
  readmeContent: z.string().optional(),
  syncRag: z.enum(['0', '1']),
  sortOrder: z.number().int('排序值须为整数').optional(),
})

type FormValues = z.infer<typeof schema>

const MAX_LOCAL_README_BYTES = 5 * 1024 * 1024

const emptyValues: FormValues = {
  repoUrl: '',
  title: '',
  description: '',
  language: '',
  stars: 0,
  tags: '',
  readmeContent: '',
  syncRag: '0',
  sortOrder: 0,
}

function toFormValues(repo: GitHubRepo | null): FormValues {
  if (!repo) return { ...emptyValues }
  return {
    repoUrl: repo.repoUrl ?? '',
    title: repo.title ?? '',
    description: repo.description ?? '',
    language: repo.language ?? '',
    stars: repo.stars ?? 0,
    tags: repo.tags ?? '',
    readmeContent: repo.readmeContent ?? '',
    syncRag: (repo.syncRag ?? '0') as '0' | '1',
    sortOrder: repo.sortOrder ?? 0,
  }
}

/**
 * 新增/编辑 GitHub 仓库:
 * 区域 1 输入链接自动拉取;区域 2 元信息;区域 3 README 编辑(支持本地上传/拖拽兜底)。
 */
export function GitHubRepoDialog({
  open,
  onOpenChange,
  repoId,
}: GitHubRepoDialogProps) {
  const isEdit = repoId != null
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fetchError, setFetchError] = useState('')
  const [uploadNotice, setUploadNotice] = useState('')
  const [dragging, setDragging] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  })

  const detailQuery = useQuery({
    queryKey: ['githubRepo', repoId],
    queryFn: () => getGitHubRepo(repoId as number),
    enabled: open && repoId != null,
  })

  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detailQuery.data) return
    if (!justOpened && form.formState.isDirty) return
    form.reset(toFormValues(detailQuery.data ?? null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detailQuery.data])

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: Partial<GitHubRepo> = {
        ...values,
        description: values.description ?? '',
        language: values.language ?? '',
        tags: values.tags ?? '',
        ...(repoId != null ? { id: repoId } : {}),
      }
      return isEdit ? updateGitHubRepo(payload) : addGitHubRepo(payload)
    },
    onSuccess: (_data, values) => {
      const syncTip = values.syncRag === '1' ? ',正在同步知识库' : ''
      toast.success(isEdit ? '仓库已保存' : `仓库已收藏${syncTip}`)
      void queryClient.invalidateQueries({ queryKey: ['githubRepos'] })
      void queryClient.invalidateQueries({ queryKey: ['githubRepo'] })
      onOpenChange(false)
    },
  })

  const fetchMutation = useMutation({
    mutationFn: (repoUrl: string) => fetchGitHubRepoPreview(repoUrl),
    onSuccess: (preview) => {
      setFetchError('')
      const current = form.getValues()
      form.reset({
        ...current,
        repoUrl: preview.repoUrl || current.repoUrl,
        title: preview.title || current.title,
        description: preview.description ?? current.description,
        language: preview.language ?? current.language,
        stars: preview.stars ?? current.stars,
        tags: preview.tags ?? current.tags,
        readmeContent: preview.readmeContent || current.readmeContent,
      })
      toast.success('已拉取仓库信息')
    },
    onError: (error) => {
      setFetchError(
        error instanceof Error
          ? error.message
          : 'GitHub API 连接失败,请尝试手动粘贴或上传本地 README.md'
      )
    },
  })

  const handleFetch = async () => {
    const valid = await form.trigger('repoUrl')
    if (!valid) return
    fetchMutation.mutate(form.getValues('repoUrl'))
  }

  const readLocalFile = (file?: File | null) => {
    if (!file) return
    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      setUploadNotice('仅支持 .md / .markdown / .txt 文本文件')
      return
    }
    if (file.size > MAX_LOCAL_README_BYTES) {
      setUploadNotice('文件超过 5MB,请精简后再上传')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      form.setValue('readmeContent', String(reader.result ?? ''), {
        shouldDirty: true,
      })
      setUploadNotice(`已读取本地文件 ${file.name}`)
    }
    reader.onerror = () => setUploadNotice('读取本地文件失败,请重试')
    reader.readAsText(file, 'utf-8')
  }

  const handleDrop = (event: React.DragEvent<HTMLTextAreaElement>) => {
    event.preventDefault()
    setDragging(false)
    readLocalFile(event.dataTransfer.files?.[0])
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !saveMutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[820px]'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑 GitHub 仓库' : '收藏 GitHub 仓库'}</DialogTitle>
          <DialogDescription>
            输入仓库地址可自动拉取简介、Star、Topics 与 README;网络不可用时也可手动填写或上传本地
            README.md。
          </DialogDescription>
        </DialogHeader>

        {isEdit && detailQuery.isError ? (
          <div className='flex h-40 flex-col items-center justify-center gap-2 text-center'>
            <p className='text-sm text-muted-foreground'>仓库详情加载失败</p>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => void detailQuery.refetch()}
            >
              重试
            </Button>
          </div>
        ) : isEdit && detailQuery.isLoading ? (
          <div className='flex h-40 items-center justify-center'>
            <Loader2 className='size-5 animate-spin text-muted-foreground' />
          </div>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
              className='grid gap-5'
            >
              {/* 区域 1:链接自动拉取 */}
              <section className='grid gap-2 rounded-lg border border-border bg-muted/20 p-3'>
                <FormField
                  control={form.control}
                  name='repoUrl'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>仓库地址</FormLabel>
                      <div className='flex items-start gap-2'>
                        <FormControl>
                          <Input
                            placeholder='https://github.com/owner/repo'
                            className='flex-1'
                            {...field}
                          />
                        </FormControl>
                        <Button
                          type='button'
                          variant='outline'
                          className='shrink-0'
                          disabled={fetchMutation.isPending}
                          onClick={() => void handleFetch()}
                        >
                          {fetchMutation.isPending ? (
                            <Loader2 className='animate-spin' />
                          ) : (
                            <Download />
                          )}
                          自动拉取
                        </Button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {fetchError && (
                  <p className='rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-400'>
                    {fetchError}
                  </p>
                )}
                <p className='text-[11px] text-muted-foreground'>
                  兼容 .git 后缀与子路径;拉取失败不影响继续手动保存。
                </p>
              </section>

              {/* 区域 2:元信息 */}
              <section className='grid gap-4'>
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-4'>
                  <FormField
                    control={form.control}
                    name='title'
                    render={({ field }) => (
                      <FormItem className='sm:col-span-2'>
                        <FormLabel>显示名称</FormLabel>
                        <FormControl>
                          <Input placeholder='如: personal-work' {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='language'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>主语言</FormLabel>
                        <FormControl>
                          <Input placeholder='Java' {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='stars'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Star 数</FormLabel>
                        <FormControl>
                          <Input
                            type='number'
                            min={0}
                            value={field.value}
                            onChange={(e) =>
                              field.onChange(Number(e.target.value) || 0)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name='description'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>简介</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          className='field-sizing-fixed'
                          placeholder='一句话说明这个仓库做什么'
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='tags'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>标签</FormLabel>
                      <FormControl>
                        <Input placeholder='tools,frontend,ai(逗号分隔)' {...field} />
                      </FormControl>
                      <FormDescription>
                        自动拉取时填充 GitHub Topics,可手动增删。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='syncRag'
                  render={({ field }) => (
                    <FormItem className='flex flex-row items-center justify-between gap-4 rounded-lg border border-border p-3'>
                      <div className='space-y-0.5'>
                        <FormLabel>同步至知识库 RAG</FormLabel>
                        <FormDescription>
                          开启后仓库名称、链接、简介与 README 会进入「GitHub项目」空间,可被主对话检索。
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value === '1'}
                          onCheckedChange={(checked) =>
                            field.onChange(checked ? '1' : '0')
                          }
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </section>

              {/* 区域 3:README 编辑与本地上传 */}
              <section className='grid gap-2'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div>
                    <p className='text-sm font-medium'>README.md</p>
                    <p className='text-[11px] text-muted-foreground'>
                      可直接把本地 .md / .markdown / .txt 文件拖进文本框
                    </p>
                  </div>
                  <div className='flex items-center gap-2'>
                    {uploadNotice && (
                      <span className='text-[11px] text-muted-foreground'>
                        {uploadNotice}
                      </span>
                    )}
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload />
                      上传 MD 文件
                    </Button>
                    <input
                      ref={fileInputRef}
                      type='file'
                      accept='.md,.markdown,.txt,text/markdown,text/plain'
                      className='hidden'
                      onChange={(e) => {
                        readLocalFile(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </div>
                </div>
                <FormField
                  control={form.control}
                  name='readmeContent'
                  render={({ field }) => (
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ''}
                        onDragOver={(e) => {
                          e.preventDefault()
                          setDragging(true)
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={handleDrop}
                        placeholder='# 项目名&#10;&#10;README 正文…'
                        className={cn(
                          'field-sizing-fixed h-[320px] resize-y overflow-y-auto font-mono text-xs leading-6 transition-colors',
                          dragging &&
                            'border-zinc-400 bg-accent/30 ring-2 ring-ring/20'
                        )}
                      />
                    </FormControl>
                  )}
                />
              </section>

              <div className='flex justify-end gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => onOpenChange(false)}
                  disabled={saveMutation.isPending}
                >
                  取消
                </Button>
                <Button type='submit' disabled={saveMutation.isPending}>
                  {saveMutation.isPending && (
                    <Loader2 className='animate-spin' />
                  )}
                  保存
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
