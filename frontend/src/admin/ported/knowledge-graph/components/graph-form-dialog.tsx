import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  addKnowledgeGraph,
  updateKnowledgeGraph,
  type KnowledgeGraphSummary,
} from '@/admin/pw-api/knowledge-graph'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Textarea } from '@/admin/components/ui/textarea'

interface GraphFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑时传当前图谱摘要;新增传 null */
  graph: KnowledgeGraphSummary | null
}

const schema = z.object({
  title: z
    .string()
    .max(160, '图谱标题长度不能超过 160')
    .refine((value) => value.trim().length > 0, '请输入图谱标题'),
  description: z.string().max(500, '图谱简介长度不能超过 500'),
})

type FormValues = z.infer<typeof schema>

const emptyValues: FormValues = { title: '', description: '' }

/** 新增/编辑图谱元信息 */
export function GraphFormDialog({
  open,
  onOpenChange,
  graph,
}: GraphFormDialogProps) {
  const isEdit = graph != null
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  })

  const [seedId, setSeedId] = useState('')
  const nextSeedId = `${open}-${graph?.id ?? 'new'}`
  if (seedId !== nextSeedId) {
    setSeedId(nextSeedId)
    if (open) {
      form.reset(
        graph
          ? { title: graph.title, description: graph.description ?? '' }
          : { ...emptyValues }
      )
    }
  }

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        title: values.title.trim(),
        description: values.description.trim(),
      }
      return isEdit
        ? updateKnowledgeGraph(graph.id, payload)
        : addKnowledgeGraph(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? '图谱已保存' : '图谱已创建')
      void queryClient.invalidateQueries({ queryKey: ['knowledgeGraphs'] })
      if (isEdit) {
        void queryClient.invalidateQueries({
          queryKey: ['knowledgeGraph', graph.id],
        })
      }
      onOpenChange(false)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !saveMutation.isPending && onOpenChange(next)}
    >
      <DialogContent className='sm:max-w-[520px]'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑图谱' : '新建图谱'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? '修改图谱标题与简介，不会影响已创建的阶段和分支。'
              : '创建后可进入画布，添加主轴阶段与左右交替的分支。'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) =>
              saveMutation.mutate(values)
            )}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='title'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>图谱标题</FormLabel>
                  <FormControl>
                    <Input
                      maxLength={160}
                      placeholder='如：Spring AI 知识库工程化路线'
                      {...field}
                    />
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
                  <FormLabel>图谱简介</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      maxLength={500}
                      placeholder='一句话说明这张图谱要梳理的知识范围'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className='mt-2'>
              <Button
                type='button'
                variant='outline'
                disabled={saveMutation.isPending}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type='submit' disabled={saveMutation.isPending}>
                {saveMutation.isPending && (
                  <Loader2 className='size-4 animate-spin' />
                )}
                {isEdit ? '保存修改' : '创建图谱'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
