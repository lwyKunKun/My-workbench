import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  addDevTemplate,
  getDevTemplate,
  updateDevTemplate,
} from '@/admin/pw-api/dev-template'
import type { DevTemplate } from '@/admin/pw-api/types'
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
import {
  RadioGroup,
  RadioGroupItem,
} from '@/admin/components/ui/radio-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'
import { Textarea } from '@/admin/components/ui/textarea'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface TemplateDialogProps {
  open: boolean
  /** 编辑时传模板 ID(回显详情),新增传 null */
  templateId: number | null
  onOpenChange: (open: boolean) => void
}

const schema = z.object({
  title: z.string().min(1, '请输入文件名称').max(128, '文件名称过长'),
  intro: z.string().max(500, '介绍过长').optional(),
  content: z.string().min(1, '请输入模板详情'),
  status: z.enum(['0', '1']),
  sort: z.number('请输入排序值').int('排序须为整数').min(0, '排序不能为负'),
})

/**
 * 新增/修改开发模板:详情为 Markdown,支持「编辑 / 预览」切换
 */
export function TemplateDialog({
  open,
  templateId,
  onOpenChange,
}: TemplateDialogProps) {
  const isEdit = templateId != null
  const queryClient = useQueryClient()
  const [contentTab, setContentTab] = useState<'edit' | 'preview'>('edit')

  // 编辑时拉取完整详情(列表行不含 content 全文展示需要)
  const { data: detail } = useQuery({
    queryKey: ['devTemplate', templateId],
    queryFn: () => getDevTemplate(templateId!),
    enabled: open && isEdit,
  })

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      intro: '',
      content: '',
      status: '0',
      sort: 0,
    },
  })

  // 打开时以 detail/默认值重置表单；详情迟到且用户未输入时补填，已输入不覆盖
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
      intro: source?.intro ?? '',
      content: source?.content ?? '',
      status: (source?.status ?? '0') as '0' | '1',
      sort: source?.sort ?? 0,
    })
    setContentTab('edit')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detail])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: DevTemplate = {
        ...values,
        intro: values.intro ?? '',
        sort: values.sort ?? 0,
      }
      return isEdit
        ? updateDevTemplate({ id: templateId!, ...payload })
        : addDevTemplate(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devTemplates'] })
      queryClient.invalidateQueries({ queryKey: ['devTemplate'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改模板' : '新增模板'}</DialogTitle>
          <DialogDescription>
            详情支持 Markdown 格式,可在「预览」中查看渲染效果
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
                  <FormLabel>文件名称</FormLabel>
                  <FormControl>
                    <Input placeholder='如 AGENTS.md' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='intro'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>介绍</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder='模板用途与特点说明(可选)'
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
                  <FormLabel>详情(Markdown)</FormLabel>
                  <Tabs
                    value={contentTab}
                    onValueChange={(v) =>
                      setContentTab(v as 'edit' | 'preview')
                    }
                  >
                    <TabsList className='w-fit'>
                      <TabsTrigger value='edit'>编辑</TabsTrigger>
                      <TabsTrigger value='preview'>预览</TabsTrigger>
                    </TabsList>
                    <TabsContent value='edit' className='mt-2'>
                      <FormControl>
                        <Textarea
                          rows={12}
                          className='min-h-[240px] font-mono text-xs leading-6'
                          placeholder='# 在此粘贴 Markdown 内容...'
                          {...field}
                        />
                      </FormControl>
                    </TabsContent>
                    <TabsContent value='preview' className='mt-2'>
                      <div className='min-h-[240px] max-h-[420px] overflow-y-auto rounded-md border bg-muted/20 p-4'>
                        {field.value ? (
                          <MarkdownViewer content={field.value} />
                        ) : (
                          <p className='text-sm text-muted-foreground'>
                            暂无内容,请先在「编辑」中输入
                          </p>
                        )}
                      </div>
                    </TabsContent>
                  </Tabs>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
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
                        <RadioGroupItem value='0' id='template-status-0' />
                        <label
                          htmlFor='template-status-0'
                          className='cursor-pointer text-sm'
                        >
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='template-status-1' />
                        <label
                          htmlFor='template-status-1'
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

            <div className='flex justify-end gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
                disabled={mutation.isPending}
              >
                取消
              </Button>
              <Button type='submit' disabled={mutation.isPending}>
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
