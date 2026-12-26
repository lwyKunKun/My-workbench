import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { AiSkillDetail } from '@/admin/pw-api/ai-skills'
import { Button } from '@/admin/components/ui/button'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/admin/components/ui/sheet'
import { Switch } from '@/admin/components/ui/switch'
import { Textarea } from '@/admin/components/ui/textarea'
import { useAiSkillDetail, useSaveAiSkill } from '../hooks'

interface SkillSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑时传 Skill id;新增传 null */
  skillId: number | null
}

const schema = z.object({
  name: z
    .string()
    .min(1, '请输入 Skill 名称')
    .max(64, '名称不能超过 64 个字符')
    .regex(
      /^[a-z][a-z0-9_-]{0,63}$/,
      '须以小写字母开头，仅含小写字母、数字、下划线或中划线'
    ),
  description: z
    .string()
    .min(1, '请输入描述与触发条件')
    .max(500, '描述不能超过 500 个字符'),
  content: z
    .string()
    .min(1, '请输入 Skill 正文')
    .max(20000, '正文不能超过 20000 个字符'),
  enabled: z.boolean(),
  autoTrigger: z.boolean(),
  sortOrder: z.number().int('排序须为整数').min(0).max(99999),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = {
  name: '',
  description: '',
  content: '',
  enabled: true,
  autoTrigger: true,
  sortOrder: 0,
}

function toFormValues(skill: AiSkillDetail): FormValues {
  return {
    name: skill.name ?? '',
    description: skill.description ?? '',
    content: skill.content ?? '',
    enabled: skill.enabled,
    autoTrigger: skill.autoTrigger,
    sortOrder: skill.sortOrder ?? 0,
  }
}

/**
 * AI Skill 编辑抽屉:名称/描述/正文/启停/排序。正文使用 Markdown 大文本框,
 * 保存后后端同步刷新内存缓存,下一次对话立即生效。
 */
export function SkillSheet({ open, onOpenChange, skillId }: SkillSheetProps) {
  const isEdit = skillId != null
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  })
  const detailQuery = useAiSkillDetail(skillId, open)
  const saveMutation = useSaveAiSkill()

  useEffect(() => {
    if (!open) return
    if (isEdit && !detailQuery.data) return
    form.reset(
      detailQuery.data ? toFormValues(detailQuery.data) : { ...emptyValues }
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detailQuery.data])

  const submitting = saveMutation.isPending
  const loadingDetail = isEdit && detailQuery.isLoading

  const onSubmit = (values: FormValues) => {
    saveMutation.mutate(
      {
        id: skillId,
        data: {
          name: values.name.trim(),
          description: values.description.trim(),
          content: values.content.trim(),
          enabled: values.enabled,
          autoTrigger: values.autoTrigger,
          sortOrder: values.sortOrder,
        },
      },
      {
        onSuccess: () => {
          toast.success(isEdit ? 'Skill 已保存' : 'Skill 已新增')
          onOpenChange(false)
        },
      }
    )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='w-full gap-0 p-0 sm:max-w-3xl'>
        <SheetHeader className='border-b border-border pr-12'>
          <SheetTitle>{isEdit ? '编辑 Skill' : '新增 Skill'}</SheetTitle>
          <SheetDescription>
            Skill
            可由主对话按描述自动触发，也可仅供功能按钮按固定名称读取；保存后下一次调用立即生效。
          </SheetDescription>
        </SheetHeader>

        {loadingDetail ? (
          <div className='flex flex-1 items-center justify-center text-sm text-muted-foreground'>
            加载中…
          </div>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className='flex min-h-0 flex-1 flex-col'
            >
              <div className='flex-1 space-y-5 overflow-y-auto px-4 py-4'>
                <div className='grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]'>
                  <FormField
                    control={form.control}
                    name='name'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>名称</FormLabel>
                        <FormControl>
                          <Input
                            placeholder='knowledge_graph_planner'
                            className='font-mono'
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          唯一标识，小写字母开头，仅支持下划线/中划线；模型用它在目录中定位
                          Skill。
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name='sortOrder'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>排序</FormLabel>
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
                        <FormDescription>小值靠前</FormDescription>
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
                      <FormLabel>描述与触发条件</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          maxLength={500}
                          placeholder='说明这个 Skill 适合什么任务、什么情况下不要触发'
                          className='resize-y'
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        直接拼入 System Prompt
                        目录；写得越明确，模型越不容易误触发。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='content'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>正文（Markdown）</FormLabel>
                      <FormControl>
                        <Textarea
                          maxLength={20000}
                          placeholder='完整的执行步骤、输出格式和边界约束…'
                          className='min-h-[360px] resize-y font-mono text-xs leading-5'
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        仅在模型调用 load_skill
                        后加载；只作为提示词文本，不会执行其中的代码。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='enabled'
                  render={({ field }) => (
                    <FormItem className='flex flex-row items-center justify-between gap-3 rounded-lg border border-border p-3'>
                      <div className='space-y-0.5'>
                        <FormLabel>启用</FormLabel>
                        <FormDescription>
                          停用后主对话不再加载该 Skill；按钮专用 Skill
                          停用时对应功能回退代码内置规则。
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='autoTrigger'
                  render={({ field }) => (
                    <FormItem className='flex flex-row items-center justify-between gap-3 rounded-lg border border-border p-3'>
                      <div className='space-y-0.5'>
                        <FormLabel>允许主对话自动触发</FormLabel>
                        <FormDescription>
                          开启后进入主对话 Skill 目录，由模型按描述判断并调用
                          load_skill；关闭后仅供笔记整理、闪念合并等功能按钮按固定名称读取。
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <SheetFooter className='flex-row justify-end border-t border-border'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={submitting}
                  onClick={() => onOpenChange(false)}
                >
                  取消
                </Button>
                <Button type='submit' disabled={submitting}>
                  {submitting && <Loader2 className='animate-spin' />}
                  保存
                </Button>
              </SheetFooter>
            </form>
          </Form>
        )}
      </SheetContent>
    </Sheet>
  )
}
