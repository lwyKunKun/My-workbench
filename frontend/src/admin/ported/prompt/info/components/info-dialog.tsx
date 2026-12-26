import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Loader2, Plus, X } from 'lucide-react'
import { uploadOss } from '@/admin/pw-api/oss'
import {
  addPrompt,
  getPrompt,
  listPromptCategory,
  updatePrompt,
} from '@/admin/pw-api/prompt'
import type { PromptImage, PromptInfo, PromptLink } from '@/admin/pw-api/types'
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/admin/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Textarea } from '@/admin/components/ui/textarea'

interface InfoDialogProps {
  open: boolean
  /** 编辑时传提示词 ID(详情含 images/links),新增传 null */
  promptId: number | null
  onOpenChange: (open: boolean) => void
}

const schema = z.object({
  title: z.string().min(1, '请输入提示词标题').max(128, '标题过长'),
  categoryId: z.number().nullable(),
  promptType: z.enum(['text', 'image', 'video', 'code']),
  source: z.enum(['original', 'collected']),
  isPublic: z.enum(['0', '1']),
  status: z.enum(['0', '1']),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
  description: z.string().max(500, '描述过长').optional(),
  content: z.string().min(1, '请输入提示词内容'),
  negativeContent: z.string().optional(),
})

type LinkDraft = { title: string; url: string; description: string }

const EMPTY_LINK: LinkDraft = { title: '', url: '', description: '' }

/**
 * 新增/修改提示词:图片走 OSS 上传、链接行内编辑,随主表一并提交
 */
export function InfoDialog({ open, promptId, onOpenChange }: InfoDialogProps) {
  const isEdit = promptId != null
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [images, setImages] = useState<PromptImage[]>([])
  const [links, setLinks] = useState<PromptLink[]>([])

  // 编辑时拉取完整详情(列表行不含 images/links)
  const { data: detail } = useQuery({
    queryKey: ['prompt', promptId],
    queryFn: () => getPrompt(promptId!),
    enabled: open && isEdit,
  })

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      categoryId: null,
      promptType: 'text',
      source: 'original',
      isPublic: '0',
      status: '0',
      sort: 0,
      description: '',
      content: '',
      negativeContent: '',
    },
  })

  // 打开时以 detail/默认值重置表单与关联数据；详情迟到且用户未输入时补填，已输入不覆盖
  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detail) return
    if (!justOpened && form.formState.isDirty) return
    const source = isEdit ? detail : undefined
    form.reset({
      title: source?.title ?? '',
      categoryId: source?.categoryId ?? null,
      promptType: source?.promptType ?? 'text',
      source: source?.source ?? 'original',
      isPublic: (source?.isPublic ?? '0') as '0' | '1',
      status: (source?.status ?? '0') as '0' | '1',
      sort: source?.sort ?? 0,
      description: source?.description ?? '',
      content: source?.content ?? '',
      negativeContent: source?.negativeContent ?? '',
    })
    setImages(source?.images ?? [])
    setLinks(source?.links ?? [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detail])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: PromptInfo = {
        ...values,
        categoryId: values.categoryId ?? undefined,
        sort: values.sort ?? 0,
        images: images.map((img, idx) => ({ ...img, sort: idx })),
        links: links.map((link, idx) => ({ ...link, sort: idx })),
      }
      return isEdit
        ? updatePrompt({ id: promptId!, ...payload })
        : addPrompt(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prompts'] })
      queryClient.invalidateQueries({ queryKey: ['prompt'] })
      onOpenChange(false)
    },
  })

  const handleFiles = async (files: FileList) => {
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        const vo = await uploadOss(file)
        setImages((prev) => [
          ...prev,
          { ossId: vo.ossId, imageUrl: vo.url, imageName: vo.originalName },
        ])
      }
    } catch {
      // 拦截器已 toast
    } finally {
      setUploading(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改提示词' : '新增提示词'}</DialogTitle>
          <DialogDescription>
            图片与关联链接随提示词一并保存,再次保存时以当前内容为准
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='title'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>标题</FormLabel>
                  <FormControl>
                    <Input placeholder='请输入提示词标题' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='categoryId'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>所属分类</FormLabel>
                    <CategorySelect
                      value={field.value}
                      onChange={field.onChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='sort'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>排序</FormLabel>
                    <FormControl>
                      <Input
                        type='number'
                        min={0}
                        value={field.value}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='promptType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>类型</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder='选择类型' />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value='text'>文本</SelectItem>
                        <SelectItem value='image'>图像</SelectItem>
                        <SelectItem value='video'>视频</SelectItem>
                        <SelectItem value='code'>代码</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='source'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>来源</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder='选择来源' />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value='original'>原创</SelectItem>
                        <SelectItem value='collected'>收集</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='isPublic'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>是否公开</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='0' id='prompt-public-0' />
                        <label
                          htmlFor='prompt-public-0'
                          className='cursor-pointer text-sm'
                        >
                          私有
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='prompt-public-1' />
                        <label
                          htmlFor='prompt-public-1'
                          className='cursor-pointer text-sm'
                        >
                          公开
                        </label>
                      </div>
                    </RadioGroup>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='status'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>状态</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='0' id='prompt-status-0' />
                        <label
                          htmlFor='prompt-status-0'
                          className='cursor-pointer text-sm'
                        >
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='prompt-status-1' />
                        <label
                          htmlFor='prompt-status-1'
                          className='cursor-pointer text-sm'
                        >
                          停用
                        </label>
                      </div>
                    </RadioGroup>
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
                  <FormLabel>描述</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder='提示词用途说明(可选)'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='content'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>提示词内容</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={6}
                      placeholder='请输入提示词内容'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='negativeContent'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>负向提示词</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder='不希望出现的内容(可选)'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* 图片:上传走 OSS,仅存引用 */}
            <div className='grid gap-2'>
              <div className='flex items-center justify-between'>
                <span className='text-sm font-medium'>参考图片</span>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? (
                    <Loader2 className='animate-spin' />
                  ) : (
                    <ImagePlus />
                  )}
                  上传图片
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type='file'
                accept='image/*'
                multiple
                className='hidden'
                onChange={(e) => {
                  if (e.target.files?.length) void handleFiles(e.target.files)
                  e.target.value = ''
                }}
                aria-label='选择图片'
              />
              {images.length === 0 ? (
                <p className='text-xs text-muted-foreground'>暂无图片</p>
              ) : (
                <div className='flex flex-wrap gap-2'>
                  {images.map((img, idx) => (
                    <div key={`${img.imageUrl}-${idx}`} className='relative'>
                      <img
                        src={img.imageUrl}
                        alt={img.imageName ?? '提示词图片'}
                        className='size-16 rounded border object-cover'
                        loading='lazy'
                      />
                      <button
                        type='button'
                        aria-label='移除图片'
                        className='absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border bg-background shadow'
                        onClick={() =>
                          setImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <X className='size-3' />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 关联链接 */}
            <div className='grid gap-2'>
              <div className='flex items-center justify-between'>
                <span className='text-sm font-medium'>关联链接</span>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() =>
                    setLinks((prev) => [...prev, { ...EMPTY_LINK }])
                  }
                >
                  <Plus />
                  添加链接
                </Button>
              </div>
              {links.length === 0 ? (
                <p className='text-xs text-muted-foreground'>暂无链接</p>
              ) : (
                <div className='grid gap-2'>
                  {links.map((link, idx) => (
                    <div
                      key={idx}
                      className='grid grid-cols-1 items-center gap-2 sm:grid-cols-[140px_1fr_140px_auto]'
                    >
                      <Input
                        placeholder='标题'
                        value={link.title}
                        onChange={(e) =>
                          setLinks((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, title: e.target.value } : l
                            )
                          )
                        }
                      />
                      <Input
                        placeholder='https://...'
                        value={link.url}
                        onChange={(e) =>
                          setLinks((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, url: e.target.value } : l
                            )
                          )
                        }
                      />
                      <Input
                        placeholder='描述(可选)'
                        value={link.description}
                        onChange={(e) =>
                          setLinks((prev) =>
                            prev.map((l, i) =>
                              i === idx
                                ? { ...l, description: e.target.value }
                                : l
                            )
                          )
                        }
                      />
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='text-destructive hover:text-destructive'
                        onClick={() =>
                          setLinks((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <X className='size-3.5' />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className='flex justify-end gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
                disabled={mutation.isPending || uploading}
              >
                取消
              </Button>
              <Button type='submit' disabled={mutation.isPending || uploading}>
                {mutation.isPending && <Loader2 className='animate-spin' />}
                确定
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

/** 分类下拉(数据来自分类列表,可留空) */
function CategorySelect({
  value,
  onChange,
}: {
  value: number | null | undefined
  onChange: (value: number | null) => void
}) {
  const { data: categories } = useQuery({
    queryKey: ['promptCategories', { name: '', status: '' }],
    queryFn: () => listPromptCategory(),
    staleTime: 60 * 1000,
  })
  const list = categories ?? []

  return (
    <Select
      value={value != null ? String(value) : 'none'}
      onValueChange={(v) => onChange(v === 'none' ? null : Number(v))}
    >
      <FormControl>
        <SelectTrigger className='w-full'>
          <SelectValue placeholder='选择分类(可选)' />
        </SelectTrigger>
      </FormControl>
      <SelectContent>
        <SelectItem value='none'>不选分类</SelectItem>
        {list.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
