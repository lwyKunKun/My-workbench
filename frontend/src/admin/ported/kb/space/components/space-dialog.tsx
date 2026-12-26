import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addKbSpace, updateKbSpace } from '@/admin/pw-api/kb'
import type { KbSpace } from '@/admin/pw-api/types'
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
import { RadioGroup, RadioGroupItem } from '@/admin/components/ui/radio-group'
import { Textarea } from '@/admin/components/ui/textarea'

interface SpaceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  space: KbSpace | null
}

const schema = z
  .object({
    name: z.string().min(1, '请输入空间名称').max(64, '名称过长'),
    description: z.string().max(500, '描述过长').optional(),
    chunkSize: z
      .number('请输入切片大小')
      .int('切片大小须为整数')
      .min(100, '不能小于 100')
      .max(8000, '不能大于 8000'),
    chunkOverlap: z
      .number('请输入切片重叠')
      .int('重叠须为整数')
      .min(0, '不能小于 0')
      .max(4000, '不能大于 4000'),
    topK: z
      .number('请输入 TopK')
      .int('TopK 须为整数')
      .min(1, '不能小于 1')
      .max(50, '不能大于 50'),
    status: z.enum(['0', '1']),
  })
  .refine((values) => values.chunkOverlap < values.chunkSize, {
    message: '切片重叠必须小于切片大小',
    path: ['chunkOverlap'],
  })

/**
 * 新增/修改知识库空间(Embedding 模型与维度由服务端配置决定,不在此编辑)
 */
export function SpaceDialog({ open, onOpenChange, space }: SpaceDialogProps) {
  const isEdit = !!space
  const queryClient = useQueryClient()

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      description: '',
      chunkSize: 800,
      chunkOverlap: 100,
      topK: 5,
      status: '0',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      name: space?.name ?? '',
      description: space?.description ?? '',
      chunkSize: space?.chunkSize ?? 800,
      chunkOverlap: space?.chunkOverlap ?? 100,
      topK: space?.topK ?? 5,
      status: (space?.status ?? '0') as '0' | '1',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, space])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: KbSpace = { ...values }
      return isEdit
        ? updateKbSpace({ id: space!.id, ...payload })
        : addKbSpace(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kbSpaces'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}
    >
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? '修改知识库空间' : '新增知识库空间'}
          </DialogTitle>
          <DialogDescription>
            Embedding
            模型与向量维度由服务端配置决定;修改切片大小/重叠后需重建索引。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>空间名称</FormLabel>
                  <FormControl>
                    <Input placeholder='如:工作文档' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='description'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>描述</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder='空间用途说明(可选)'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
              <FormField
                control={form.control}
                name='chunkSize'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>切片大小(token)</FormLabel>
                    <FormControl>
                      <Input
                        type='number'
                        min={100}
                        max={8000}
                        value={field.value}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='chunkOverlap'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>切片重叠(token)</FormLabel>
                    <FormControl>
                      <Input
                        type='number'
                        min={0}
                        max={4000}
                        value={field.value}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='topK'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>TopK</FormLabel>
                    <FormControl>
                      <Input
                        type='number'
                        min={1}
                        max={50}
                        value={field.value}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormDescription>
              {space?.embeddingModel
                ? `当前模型:${space.embeddingModel} / ${space.dimension ?? '-'} 维`
                : '默认使用服务端配置的 embedding 模型(当前 1024 维)'}
            </FormDescription>
            <FormField
              control={form.control}
              name='status'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>状态</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='0' id='kb-space-status-0' />
                        <label
                          htmlFor='kb-space-status-0'
                          className='cursor-pointer text-sm'
                        >
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='kb-space-status-1' />
                        <label
                          htmlFor='kb-space-status-1'
                          className='cursor-pointer text-sm'
                        >
                          停用
                        </label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
