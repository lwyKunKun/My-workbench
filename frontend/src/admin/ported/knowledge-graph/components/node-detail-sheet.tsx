import { useState } from 'react'
import { z } from 'zod'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react'
import { toast } from 'sonner'
import { getFlashNote } from '@/admin/pw-api/flash'
import {
  addKnowledgeNode,
  deleteKnowledgeNode,
  updateKnowledgeNode,
  type KnowledgeGraphDetail,
  type KnowledgeNode,
  type KnowledgeNodeCreatePayload,
  type KnowledgeNodeNoteMode,
  type KnowledgeNodeType,
  type KnowledgeNodeUpdatePayload,
} from '@/admin/pw-api/knowledge-graph'
import { formatFlashTime } from '@/admin/ported/flash/lib'
import { cn } from '@/admin/pw-lib/utils'
import { Badge } from '@/admin/components/ui/badge'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'
import { Textarea } from '@/admin/components/ui/textarea'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { NoteMarkdown } from '@/admin/components/note-markdown'
import { NoteVisualPickerDialog } from '@/admin/components/note-visual-picker-dialog'

export type NodeSheetRequest =
  | { mode: 'view'; nodeId: number }
  | { mode: 'edit'; nodeId: number }
  | {
      mode: 'create'
      nodeType: KnowledgeNodeType
      parentId: number | null
    }

type SheetMode = 'view' | 'edit' | 'create'

interface NodeDetailSheetProps {
  graphId: number
  detail: KnowledgeGraphDetail
  /** 每次打开/切换目标由父级通过 key 重新挂载本组件 */
  request: NodeSheetRequest
  onClose: () => void
}

const nodeFormSchema = z.object({
  title: z
    .string()
    .max(160, '节点标题长度不能超过 160')
    .refine((value) => value.trim().length > 0, '请输入节点标题'),
  summary: z.string().max(500, '摘要长度不能超过 500'),
  badgeText: z.string().max(32, '徽章文案长度不能超过 32'),
  category: z.string().max(64, '分类标签长度不能超过 64'),
  tags: z.string().max(500, '标签总长度不能超过 500'),
  content: z.string().max(200_000, '正文内容过大'),
  sortOrder: z
    .string()
    .regex(/^\d*$/, '排序值须为非负整数')
    .max(6, '排序值过大'),
  highlighted: z.boolean(),
  noteMode: z.enum(['INLINE', 'LINK']),
  linkedNoteId: z.string().regex(/^\d*$/, '关联笔记 id 须为数字'),
  /** 弱关联个人 Wiki 相对路径，可空 */
  wikiPath: z.string().max(500, 'Wiki 路径过长'),
  wikiRootCode: z.string().max(32, 'Wiki 根 code 过长'),
}).superRefine((values, ctx) => {
  if (
    values.noteMode === 'LINK' &&
    !/^[1-9]\d*$/.test(values.linkedNoteId.trim())
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['linkedNoteId'],
      message: '请选择关联笔记',
    })
  }
})

type NodeFormValues = z.infer<typeof nodeFormSchema>

const emptyFormValues: NodeFormValues = {
  title: '',
  summary: '',
  badgeText: '',
  category: '',
  tags: '',
  content: '',
  sortOrder: '',
  highlighted: false,
  noteMode: 'INLINE',
  linkedNoteId: '',
  wikiPath: '',
  wikiRootCode: '',
}

function nodeToFormValues(node: KnowledgeNode): NodeFormValues {
  return {
    title: node.title ?? '',
    summary: node.summary ?? '',
    badgeText: node.badgeText ?? '',
    category: node.category ?? '',
    tags: (node.tags ?? []).join(', '),
    content: node.content ?? '',
    sortOrder: String(node.sortOrder ?? 0),
    highlighted: Boolean(node.highlighted),
    noteMode: node.noteMode ?? 'INLINE',
    linkedNoteId: node.linkedNoteId != null ? String(node.linkedNoteId) : '',
    wikiPath: node.wikiPath ?? '',
    wikiRootCode: node.wikiRootCode ?? '',
  }
}

function parseLinkedNoteId(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  const id = Number(trimmed)
  return Number.isSafeInteger(id) ? id : null
}

function parseTags(raw: string): string[] {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const part of raw.split(/[,，]/)) {
    const tag = part.trim()
    if (tag && !seen.has(tag)) {
      seen.add(tag)
      tags.push(tag)
    }
  }
  return tags
}

function compareMainOrder(a: KnowledgeNode, b: KnowledgeNode): number {
  const sa = a.sortOrder ?? Number.MAX_SAFE_INTEGER
  const sb = b.sortOrder ?? Number.MAX_SAFE_INTEGER
  return sa !== sb ? sa - sb : a.id - b.id
}

function countBranchDescendants(
  rootId: number,
  nodes: KnowledgeNode[]
): number {
  const childrenByParent = new Map<number, number[]>()
  for (const node of nodes) {
    if (node.parentId == null) continue
    const siblings = childrenByParent.get(node.parentId)
    if (siblings) siblings.push(node.id)
    else childrenByParent.set(node.parentId, [node.id])
  }
  const visited = new Set<number>([rootId])
  const queue = [rootId]
  let count = 0
  while (queue.length > 0) {
    const current = queue.shift() as number
    for (const child of childrenByParent.get(current) ?? []) {
      if (visited.has(child)) continue
      visited.add(child)
      count += 1
      queue.push(child)
    }
  }
  return count
}

/**
 * 节点详情 / 编辑 / 新增抽屉(右侧 Sheet):
 * - 展示完整 Markdown 正文、标签、分类/徽章;
 * - 可在抽屉内切换到编辑、给当前节点新增分支/子节点,或删除节点(提示级联后代数量)。
 */
export function NodeDetailSheet({
  graphId,
  detail,
  request,
  onClose,
}: NodeDetailSheetProps) {
  const queryClient = useQueryClient()
  const initialNode =
    request.mode === 'create'
      ? null
      : (detail.nodes.find((node) => node.id === request.nodeId) ?? null)

  const [mode, setMode] = useState<SheetMode>(request.mode)
  const [createContext, setCreateContext] = useState<{
    nodeType: KnowledgeNodeType
    parentId: number | null
  } | null>(
    request.mode === 'create'
      ? { nodeType: request.nodeType, parentId: request.parentId }
      : null
  )
  const [contentTab, setContentTab] = useState<'edit' | 'preview'>('edit')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const form = useForm<NodeFormValues>({
    resolver: zodResolver(nodeFormSchema),
    defaultValues: initialNode
      ? nodeToFormValues(initialNode)
      : emptyFormValues,
  })
  const watchedNoteMode = useWatch({ control: form.control, name: 'noteMode' })
  const watchedLinkedNoteId = useWatch({
    control: form.control,
    name: 'linkedNoteId',
  })
  const formNoteMode: KnowledgeNodeNoteMode = watchedNoteMode ?? 'INLINE'
  const activeNoteMode: KnowledgeNodeNoteMode =
    mode === 'view' ? (initialNode?.noteMode ?? 'INLINE') : formNoteMode
  const activeLinkedNoteId =
    activeNoteMode !== 'LINK'
      ? null
      : mode === 'view'
        ? (initialNode?.linkedNoteId ?? null)
        : parseLinkedNoteId(watchedLinkedNoteId ?? '')

  const linkedNoteQuery = useQuery({
    queryKey: ['flashNote', activeLinkedNoteId],
    queryFn: () => getFlashNote(activeLinkedNoteId as number),
    enabled: activeLinkedNoteId != null,
    staleTime: 30_000,
  })
  const linkedNote = linkedNoteQuery.data ?? null
  const linkedNoteLoading =
    activeLinkedNoteId != null && linkedNoteQuery.isPending
  const linkedNoteMissing =
    activeLinkedNoteId != null &&
    !linkedNoteQuery.isPending &&
    (linkedNoteQuery.isError || linkedNote == null)

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ['knowledgeGraph', graphId],
    })
    void queryClient.invalidateQueries({ queryKey: ['knowledgeGraphs'] })
  }

  const saveMutation = useMutation({
    mutationFn: (values: NodeFormValues) => {
      const activeType: KnowledgeNodeType =
        mode === 'create'
          ? (createContext?.nodeType ?? 'BRANCH')
          : (initialNode?.nodeType ?? 'MAIN')
      const common = {
        title: values.title.trim(),
        summary: values.summary.trim(),
        content: values.content,
        tags: parseTags(values.tags),
        badgeText: activeType === 'MAIN' ? values.badgeText.trim() : '',
        category: activeType === 'BRANCH' ? values.category.trim() : '',
        noteMode: values.noteMode,
        linkedNoteId:
          values.noteMode === 'LINK'
            ? parseLinkedNoteId(values.linkedNoteId)
            : null,
        wikiPath: values.wikiPath.trim() || null,
        wikiRootCode: values.wikiRootCode.trim() || null,
        sortOrder:
          values.sortOrder.trim() === ''
            ? undefined
            : Number(values.sortOrder.trim()),
      }
      if (mode === 'create') {
        const payload: KnowledgeNodeCreatePayload = {
          ...common,
          nodeType: activeType,
          parentId:
            activeType === 'BRANCH' ? (createContext?.parentId ?? null) : null,
          highlighted: activeType === 'MAIN' ? values.highlighted : false,
        }
        return addKnowledgeNode(graphId, payload)
      }
      if (!initialNode) {
        return Promise.reject(new Error('节点不存在或已被删除'))
      }
      const payload: KnowledgeNodeUpdatePayload = {
        ...common,
        ...(activeType === 'MAIN' ? { highlighted: values.highlighted } : {}),
      }
      return updateKnowledgeNode(graphId, initialNode.id, payload)
    },
    onSuccess: () => {
      toast.success(mode === 'create' ? '节点已新增' : '节点已保存')
      invalidate()
      onClose()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!initialNode) {
        return Promise.reject(new Error('节点不存在或已被删除'))
      }
      return deleteKnowledgeNode(graphId, initialNode.id)
    },
    onSuccess: () => {
      toast.success('节点已删除')
      setDeleteOpen(false)
      invalidate()
      onClose()
    },
  })

  const activeType: KnowledgeNodeType =
    mode === 'create'
      ? (createContext?.nodeType ?? 'BRANCH')
      : (initialNode?.nodeType ?? 'MAIN')
  const isMain = activeType === 'MAIN'

  const sortedMains = detail.nodes
    .filter((node) => node.nodeType === 'MAIN' && node.parentId == null)
    .sort(compareMainOrder)
  const stageNumber = initialNode
    ? Math.max(
        1,
        sortedMains.findIndex((node) => node.id === initialNode.id) + 1
      )
    : sortedMains.length + 1

  const parentNode =
    createContext?.parentId != null
      ? detail.nodes.find((node) => node.id === createContext.parentId)
      : undefined
  const descendantCount = initialNode
    ? countBranchDescendants(initialNode.id, detail.nodes)
    : 0
  const isBusy = saveMutation.isPending || deleteMutation.isPending
  const missing = mode !== 'create' && !initialNode

  const title =
    mode === 'view'
      ? '节点详情'
      : mode === 'edit'
        ? '编辑节点'
        : isMain
          ? '新增阶段'
          : '新增分支节点'

  const description =
    mode === 'view'
      ? isMain
        ? `主轴阶段 · 第 ${stageNumber} 阶段`
        : '分支节点'
      : mode === 'edit'
        ? isMain
          ? '修改节点内容与阶段展示属性，保存后立即生效'
          : '修改节点内容与展示属性，保存后立即生效'
        : isMain
          ? '新增的阶段会追加到主轴末尾，可在表单中调整排序值'
          : `挂载在「${parentNode?.title ?? '当前节点'}」之下`

  const openNoteInNewTab = (noteId: number, edit = false) => {
    const url = edit
      ? `/notes?note=${noteId}&edit=1`
      : `/notes?note=${noteId}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  /** 弱关联 Wiki：跳转个人 Wiki 深链浏览（path=目录 file=文件名） */
  const openWikiPath = (wikiPath: string, rootCode?: string | null) => {
    const segments = wikiPath.replace(/^\/+/, '').split('/')
    const file = segments.pop() ?? ''
    const dir = segments.join('/')
    const root = rootCode ? `&root=${encodeURIComponent(rootCode)}` : ''
    const url = `/knowledge/wiki?path=${encodeURIComponent(dir)}&file=${encodeURIComponent(file)}${root}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const switchNoteMode = (next: KnowledgeNodeNoteMode) => {
    form.setValue('noteMode', next, {
      shouldValidate: form.formState.isSubmitted,
    })
    if (next === 'INLINE') {
      form.clearErrors('linkedNoteId')
      setPickerOpen(false)
    } else if (activeLinkedNoteId == null) {
      setPickerOpen(true)
    }
  }

  const selectLinkedNote = (note: { id: number }) => {
    form.setValue('linkedNoteId', String(note.id), {
      shouldValidate: true,
      shouldDirty: true,
    })
    setPickerOpen(false)
  }

  const startRelink = () => {
    if (!initialNode) return
    form.reset({
      ...nodeToFormValues(initialNode),
      noteMode: 'LINK',
      linkedNoteId: '',
    })
    setPickerOpen(true)
    setContentTab('edit')
    setMode('edit')
  }

  /** 转为节点内置笔记:只切模式,不改写 content 草稿 */
  const convertToInline = () => {
    if (mode === 'view') {
      if (!initialNode) return
      form.reset({
        ...nodeToFormValues(initialNode),
        noteMode: 'INLINE',
      })
      setContentTab('edit')
      setMode('edit')
      return
    }
    form.setValue('noteMode', 'INLINE', {
      shouldValidate: form.formState.isSubmitted,
    })
    form.clearErrors('linkedNoteId')
    setPickerOpen(false)
  }

  const startEdit = () => {
    if (!initialNode) return
    form.reset(nodeToFormValues(initialNode))
    setContentTab('edit')
    setPickerOpen(false)
    setMode('edit')
  }

  const startAddChild = () => {
    if (!initialNode) return
    setCreateContext({ nodeType: 'BRANCH', parentId: initialNode.id })
    form.reset({ ...emptyFormValues })
    setContentTab('edit')
    setPickerOpen(false)
    setMode('create')
  }

  const handleCancel = () => {
    if (initialNode) {
      form.reset(nodeToFormValues(initialNode))
      setPickerOpen(false)
      setMode('view')
    } else {
      onClose()
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose()
      }}
    >
      <SheetContent
        side='right'
        className='flex w-full flex-col gap-0 p-0 sm:max-w-[640px]'
      >
        <SheetHeader className='shrink-0 gap-1 border-b px-6 py-5 pr-12'>
          <SheetTitle className='text-base'>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>

        {missing ? (
          <>
            <div className='flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center'>
              <p className='text-sm text-muted-foreground'>
                节点不存在或已被删除
              </p>
            </div>
            <SheetFooter className='shrink-0 flex-row justify-end border-t px-6 py-4'>
              <Button type='button' variant='outline' onClick={onClose}>
                关闭
              </Button>
            </SheetFooter>
          </>
        ) : mode === 'view' && initialNode ? (
          <>
            <div className='min-h-0 flex-1 overflow-y-auto px-6 py-5'>
              <div className='flex flex-wrap items-center gap-2'>
                {isMain ? (
                  <span className='rounded-full bg-[#123c30] px-3 py-1 text-[11px] leading-4 font-semibold tracking-[0.08em] text-[#f7f3e8]'>
                    {initialNode.badgeText?.trim() || `第 ${stageNumber} 阶段`}
                  </span>
                ) : (
                  <Badge
                    variant='outline'
                    className='rounded-full text-[11px] font-normal text-muted-foreground'
                  >
                    {initialNode.category || '分支'}
                  </Badge>
                )}
                <Badge
                  variant='outline'
                  className='rounded-full text-[11px] font-normal text-muted-foreground'
                >
                  {isMain ? '主轴阶段' : '分支节点'}
                </Badge>
                {initialNode.noteMode === 'LINK' && (
                  <Badge
                    variant='outline'
                    className='gap-1 rounded-full text-[11px] font-normal text-muted-foreground'
                  >
                    <Link2 className='size-3' />
                    关联笔记
                  </Badge>
                )}
                {initialNode.wikiPath && (
                  <Badge
                    variant='outline'
                    className={cn(
                      'gap-1 rounded-full text-[11px] font-normal',
                      initialNode.wikiPathExists === false
                        ? 'border-rose-500/20 text-rose-700 dark:text-rose-400'
                        : 'text-sky-700 dark:text-sky-400'
                    )}
                  >
                    <FileText className='size-3' />
                    Wiki
                    {initialNode.wikiPathExists === false ? ' · 失效' : ''}
                  </Badge>
                )}
                {isMain && initialNode.highlighted && (
                  <Badge
                    variant='outline'
                    className='rounded-full border-emerald-200 bg-emerald-50 text-[11px] font-normal text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  >
                    主轴连线已高亮
                  </Badge>
                )}
              </div>

              <h2 className='mt-4 text-xl leading-7 font-semibold tracking-tight'>
                {initialNode.title}
              </h2>
              {initialNode.summary && (
                <p className='mt-2 text-sm leading-6 text-muted-foreground'>
                  {initialNode.summary}
                </p>
              )}

              {initialNode.tags.length > 0 && (
                <div className='mt-4 flex flex-wrap gap-1.5'>
                  {initialNode.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant='secondary'
                      className='rounded-full px-2 py-0 text-[11px] font-normal text-muted-foreground'
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              {initialNode.wikiPath && (
                <div className='mt-4 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3'>
                  <div className='flex items-start gap-2'>
                    <FileText className='mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400' />
                    <div className='min-w-0 flex-1'>
                      <p className='text-xs font-medium text-sky-800 dark:text-sky-300'>
                        弱关联个人 Wiki
                        {initialNode.wikiPathExists === false && (
                          <span className='ms-1 text-rose-600 dark:text-rose-400'>
                            （文件不存在或已移动）
                          </span>
                        )}
                      </p>
                      <p className='mt-0.5 truncate font-mono text-[11px] text-muted-foreground'>
                        {initialNode.wikiPath}
                      </p>
                    </div>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      className='h-7 shrink-0 gap-1 px-2 text-xs'
                      onClick={() => openWikiPath(initialNode.wikiPath!, initialNode.wikiRootCode)}
                    >
                      <ExternalLink className='size-3.5' />
                      打开
                    </Button>
                  </div>
                </div>
              )}

              <div className='my-5 h-px bg-border' />

              {initialNode.noteMode === 'LINK' ? (
                <div className='space-y-3'>
                  {activeLinkedNoteId == null ? (
                    <p className='text-sm text-muted-foreground'>
                      尚未关联笔记，点击下方「编辑」选择一篇笔记。
                    </p>
                  ) : linkedNoteLoading ? (
                    <div className='flex items-center gap-2 py-8 text-sm text-muted-foreground'>
                      <Loader2 className='size-4 animate-spin' />
                      正在读取笔记…
                    </div>
                  ) : linkedNoteMissing ? (
                    <MissingLinkedNote
                      onRelink={startRelink}
                      onConvertInline={convertToInline}
                    />
                  ) : linkedNote ? (
                    <>
                      <LinkedNoteHeader
                        title={
                          linkedNote.title?.trim() ||
                          initialNode.linkedNoteTitle ||
                          '未命名笔记'
                        }
                        updateTime={linkedNote.updateTime}
                        onOpen={() =>
                          openNoteInNewTab(activeLinkedNoteId, false)
                        }
                        onEdit={() =>
                          openNoteInNewTab(activeLinkedNoteId, true)
                        }
                        onRelink={startRelink}
                      />
                      {linkedNote.content ? (
                        <NoteMarkdown
                          content={linkedNote.content}
                          className='text-sm text-foreground'
                        />
                      ) : (
                        <p className='text-sm text-muted-foreground'>
                          该笔记暂无正文内容。
                        </p>
                      )}
                    </>
                  ) : null}
                </div>
              ) : initialNode.content ? (
                <NoteMarkdown
                  content={initialNode.content}
                  className='text-sm text-foreground'
                />
              ) : (
                <p className='text-sm text-muted-foreground'>
                  暂无正文内容，点击下方「编辑」补充 Markdown。
                </p>
              )}
            </div>

            <SheetFooter className='mt-0 shrink-0 flex-row items-center justify-between gap-2 border-t px-6 py-4'>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                className='gap-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/30 dark:hover:text-rose-300'
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className='size-4' />
                删除
              </Button>
              <div className='flex items-center gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='gap-1.5'
                  onClick={startAddChild}
                >
                  <Plus className='size-4' />
                  {isMain ? '新增分支' : '新增子节点'}
                </Button>
                <Button
                  type='button'
                  size='sm'
                  className='gap-1.5'
                  onClick={startEdit}
                >
                  <Pencil className='size-4' />
                  编辑
                </Button>
              </div>
            </SheetFooter>
          </>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((values) =>
                saveMutation.mutate(values)
              )}
              className='flex min-h-0 flex-1 flex-col'
            >
              <div className='min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5'>
                <FormField
                  control={form.control}
                  name='title'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>节点标题</FormLabel>
                      <FormControl>
                        <Input
                          maxLength={160}
                          placeholder={
                            isMain
                              ? '如：打通文档摄取管线'
                              : '如：Spring AI 双模型装配'
                          }
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='summary'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>卡片摘要</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          maxLength={500}
                          placeholder='展示在卡片标题下的 1–2 行简述'
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className='grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_150px]'>
                  {isMain ? (
                    <FormField
                      control={form.control}
                      name='badgeText'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>阶段徽章</FormLabel>
                          <FormControl>
                            <Input
                              maxLength={32}
                              placeholder={`第 ${stageNumber} 阶段（留空按序号显示）`}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ) : (
                    <FormField
                      control={form.control}
                      name='category'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>分类标签</FormLabel>
                          <FormControl>
                            <Input
                              maxLength={64}
                              placeholder='显示在卡片左上角，如：检索层'
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  <FormField
                    control={form.control}
                    name='sortOrder'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>排序值</FormLabel>
                        <FormControl>
                          <Input
                            type='number'
                            min={0}
                            max={999999}
                            step={1}
                            placeholder={
                              mode === 'create' ? '留空自动追加' : undefined
                            }
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {isMain && (
                  <FormField
                    control={form.control}
                    name='highlighted'
                    render={({ field }) => (
                      <FormItem className='flex flex-row items-center justify-between gap-4 rounded-lg border bg-muted/20 px-3 py-2.5'>
                        <div className='space-y-1'>
                          <FormLabel>高亮主轴连线</FormLabel>
                          <FormDescription>
                            开启后，从该阶段指向下一阶段的主轴连线显示为翠绿色。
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
                )}

                <FormField
                  control={form.control}
                  name='tags'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>标签</FormLabel>
                      <FormControl>
                        <Input
                          maxLength={500}
                          placeholder='用逗号分隔，如：Spring AI, RAG, 检索'
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        最多 12 个标签，详情抽屉中展示为标签胶囊。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='wikiRootCode'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Wiki 根 code（可选）</FormLabel>
                      <FormControl>
                        <Input
                          maxLength={32}
                          placeholder='空=默认根；如 personal / investing'
                          className='font-mono text-xs'
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='wikiPath'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>弱关联个人 Wiki（可选）</FormLabel>
                      <div className='flex gap-2'>
                        <FormControl>
                          <Input
                            maxLength={500}
                            placeholder='如 index.md 或 personal-growth/concepts/选择必含代价.md'
                            className='font-mono text-xs'
                            {...field}
                          />
                        </FormControl>
                        {field.value.trim() && (
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            className='h-9 shrink-0 gap-1 px-2 text-xs'
                            onClick={() =>
                              openWikiPath(
                                field.value.trim(),
                                form.getValues('wikiRootCode') || null
                              )
                            }
                          >
                            <ExternalLink className='size-3.5' />
                            打开
                          </Button>
                        )}
                      </div>
                      <FormDescription>
                        仅存路径引用，不合并存储。图谱是结构表达，Wiki 仍是知识真源。清空即解除关联。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className='space-y-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='space-y-0.5'>
                      <p className='text-sm leading-none font-medium'>
                        节点内容
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        手写 Markdown，或关联一篇已有笔记
                      </p>
                    </div>
                    <div className='flex items-center rounded-md border border-border p-0.5'>
                      <button
                        type='button'
                        onClick={() => switchNoteMode('INLINE')}
                        className={cn(
                          'flex items-center gap-1 rounded px-2.5 py-1 text-xs transition-colors',
                          formNoteMode === 'INLINE'
                            ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <FileText className='size-3' />
                        手写正文
                      </button>
                      <button
                        type='button'
                        onClick={() => switchNoteMode('LINK')}
                        className={cn(
                          'flex items-center gap-1 rounded px-2.5 py-1 text-xs transition-colors',
                          formNoteMode === 'LINK'
                            ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <Link2 className='size-3' />
                        关联笔记
                      </button>
                    </div>
                  </div>

                  {formNoteMode === 'LINK' ? (
                    <div className='space-y-3'>
                      {activeLinkedNoteId != null &&
                        (linkedNoteLoading ? (
                          <div className='flex items-center gap-2 rounded-lg border border-border px-3.5 py-4 text-sm text-muted-foreground'>
                            <Loader2 className='size-4 animate-spin' />
                            正在读取笔记…
                          </div>
                        ) : linkedNoteMissing ? (
                          <MissingLinkedNote
                            onRelink={() => {
                              setPickerOpen(true)
                            }}
                            onConvertInline={convertToInline}
                          />
                        ) : linkedNote ? (
                          <>
                            <LinkedNoteHeader
                              title={
                                linkedNote.title?.trim() ||
                                initialNode?.linkedNoteTitle ||
                                '未命名笔记'
                              }
                              updateTime={linkedNote.updateTime}
                              onOpen={() =>
                                openNoteInNewTab(activeLinkedNoteId, false)
                              }
                              onEdit={() =>
                                openNoteInNewTab(activeLinkedNoteId, true)
                              }
                              onRelink={() => {
                                setPickerOpen(true)
                              }}
                            />
                            {linkedNote.content ? (
                              <div className='max-h-[320px] min-h-[120px] overflow-y-auto rounded-md border bg-muted/20 p-4 text-sm'>
                                <NoteMarkdown content={linkedNote.content} />
                              </div>
                            ) : (
                              <p className='text-sm text-muted-foreground'>
                                该笔记暂无正文内容。
                              </p>
                            )}
                          </>
                        ) : null)}

                      {activeLinkedNoteId == null && (
                        <div className='flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/15 px-4 py-6 text-center'>
                          <span className='flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
                            <Link2 className='size-4' strokeWidth={1.75} />
                          </span>
                          <div>
                            <p className='text-sm text-muted-foreground'>
                              还没有选择关联笔记
                            </p>
                            <p className='mt-0.5 text-xs text-muted-foreground/80'>
                              打开可视化选择器，浏览摘要并预览全文
                            </p>
                          </div>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            className='mt-1 h-8 gap-1.5 rounded-lg text-xs'
                            onClick={() => setPickerOpen(true)}
                          >
                            <Link2 className='size-3.5' />
                            选择笔记
                          </Button>
                        </div>
                      )}

                      {activeLinkedNoteId != null &&
                        !linkedNoteMissing && (
                          <div className='flex flex-wrap gap-2'>
                            <Button
                              type='button'
                              variant='outline'
                              size='sm'
                              className='h-8 gap-1.5 text-xs'
                              onClick={() => setPickerOpen(true)}
                            >
                              <Link2 className='size-3.5' />
                              更换笔记
                            </Button>
                            <Button
                              type='button'
                              variant='ghost'
                              size='sm'
                              className='h-8 text-xs text-muted-foreground'
                              onClick={convertToInline}
                            >
                              转为节点内置笔记
                            </Button>
                          </div>
                        )}

                      {form.formState.errors.linkedNoteId?.message && (
                        <p className='text-sm text-destructive'>
                          {form.formState.errors.linkedNoteId.message}
                        </p>
                      )}
                      <p className='text-[11px] leading-5 text-muted-foreground'>
                        关联笔记不会覆盖原有手写正文；切回「手写正文」后草稿仍保留。
                      </p>
                    </div>
                  ) : (
                    <FormField
                      control={form.control}
                      name='content'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>正文（Markdown）</FormLabel>
                          <Tabs
                            value={contentTab}
                            onValueChange={(value) =>
                              setContentTab(value as 'edit' | 'preview')
                            }
                          >
                            <TabsList className='w-fit'>
                              <TabsTrigger value='edit'>编辑</TabsTrigger>
                              <TabsTrigger value='preview'>预览</TabsTrigger>
                            </TabsList>
                            <TabsContent value='edit' className='mt-2'>
                              <FormControl>
                                <Textarea
                                  rows={14}
                                  className='min-h-[280px] font-mono text-xs leading-6'
                                  placeholder='# 在此输入 Markdown 正文...'
                                  {...field}
                                />
                              </FormControl>
                            </TabsContent>
                            <TabsContent value='preview' className='mt-2'>
                              <div className='max-h-[420px] min-h-[280px] overflow-y-auto rounded-md border bg-muted/20 p-4 text-sm'>
                                {field.value ? (
                                  <NoteMarkdown content={field.value} />
                                ) : (
                                  <p className='text-sm text-muted-foreground'>
                                    暂无内容，请先在「编辑」中输入
                                  </p>
                                )}
                              </div>
                            </TabsContent>
                          </Tabs>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              </div>

              <SheetFooter className='mt-0 shrink-0 flex-row justify-end gap-2 border-t px-6 py-4'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={saveMutation.isPending}
                  onClick={handleCancel}
                >
                  取消
                </Button>
                <Button type='submit' disabled={saveMutation.isPending}>
                  {saveMutation.isPending && (
                    <Loader2 className='size-4 animate-spin' />
                  )}
                  {mode === 'create' ? '创建节点' : '保存修改'}
                </Button>
              </SheetFooter>
            </form>
          </Form>
        )}

        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={(open) => {
            if (!deleteMutation.isPending) setDeleteOpen(open)
          }}
          title='删除节点'
          desc={
            descendantCount > 0
              ? `删除「${initialNode?.title ?? ''}」将同时移除它下方的 ${descendantCount} 个分支后代节点，且不可恢复。`
              : `删除「${initialNode?.title ?? ''}」后不可恢复。`
          }
          confirmText='删除'
          cancelBtnText='取消'
          destructive
          isLoading={deleteMutation.isPending}
          handleConfirm={() => deleteMutation.mutate()}
        />

        {pickerOpen && (
          <NoteVisualPickerDialog
            key={`${activeLinkedNoteId ?? 'none'}-${mode}`}
            open
            onOpenChange={(next) => {
              if (!next) setPickerOpen(false)
            }}
            value={linkedNoteMissing ? null : activeLinkedNoteId}
            onSelect={selectLinkedNote}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** 关联笔记失效时的兜底操作区 */
function MissingLinkedNote({
  onRelink,
  onConvertInline,
}: {
  onRelink: () => void
  onConvertInline: () => void
}) {
  return (
    <div className='rounded-lg border border-dashed border-border bg-muted/20 px-4 py-5'>
      <div className='flex items-start gap-2.5'>
        <Unlink className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
        <div className='min-w-0 space-y-1'>
          <p className='text-sm font-medium'>原笔记已删除</p>
          <p className='text-xs leading-5 text-muted-foreground'>
            可以重新选择一篇笔记，或转为节点内置正文继续使用原有手写草稿。
          </p>
        </div>
      </div>
      <div className='mt-3 flex flex-wrap gap-2'>
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='h-8 gap-1.5 text-xs'
          onClick={onRelink}
        >
          <Link2 className='size-3.5' />
          重新关联
        </Button>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-8 text-xs text-muted-foreground'
          onClick={onConvertInline}
        >
          转为节点内置笔记
        </Button>
      </div>
    </div>
  )
}

/** 关联笔记信息条:标题 + 更新时间 + 打开/编辑/更换 */
function LinkedNoteHeader({
  title,
  updateTime,
  onOpen,
  onEdit,
  onRelink,
}: {
  title: string
  updateTime?: string
  onOpen: () => void
  onEdit: () => void
  onRelink: () => void
}) {
  return (
    <div className='rounded-lg border border-border bg-muted/20 px-3.5 py-3'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='min-w-0'>
          <div className='flex items-center gap-1.5 text-sm font-medium'>
            <FileText className='size-3.5 shrink-0 text-muted-foreground' />
            <span className='truncate'>{title}</span>
          </div>
          <p className='mt-1 font-mono text-[11px] text-muted-foreground'>
            {formatFlashTime(updateTime)} 更新
          </p>
        </div>
        <div className='flex shrink-0 flex-wrap items-center gap-0.5'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none'
            onClick={onOpen}
          >
            <ExternalLink className='size-3.5' />
            打开
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none'
            onClick={onEdit}
          >
            <Pencil className='size-3.5' />
            编辑
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='h-7 gap-1 rounded-md px-2 text-xs text-muted-foreground shadow-none'
            onClick={onRelink}
          >
            <Link2 className='size-3.5' />
            更换
          </Button>
        </div>
      </div>
    </div>
  )
}
