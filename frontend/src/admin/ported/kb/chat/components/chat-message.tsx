import { useState } from 'react'
import { Bot, Copy, ListTodo, Loader2, NotebookPen, RotateCcw, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { addFlashNote } from '@/admin/pw-api/flash'
import { wikiDraft } from '@/admin/pw-api/life'
import { addTask } from '@/admin/pw-api/task'
import { stripMarkdownTitle } from '@/admin/pw-lib/markdown-title'
import { Button } from '@/admin/components/ui/button'
import { WikiRootPickDialog } from '@/admin/components/wiki-root-pick-dialog'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import type { ChatMessage as ChatMessageData } from '../use-kb-chat'
import { CitationBadge } from './citation-badge'
import { CitationPanel } from './citation-panel'

interface ChatMessageProps {
  message: ChatMessageData
  streaming: boolean
  canRegenerate: boolean
  onRegenerate: () => void
}

/** 单条消息:用户右侧深色气泡,助手无框化 Markdown + 引用 */
export function ChatMessage({
  message,
  streaming,
  canRegenerate,
  onRegenerate,
}: ChatMessageProps) {
  const [savingFlash, setSavingFlash] = useState(false)
  const [savingTask, setSavingTask] = useState(false)
  const [savingWiki, setSavingWiki] = useState(false)
  const [wikiPickOpen, setWikiPickOpen] = useState(false)

  if (message.role === 'user') {
    return (
      <div className='flex justify-end'>
        <div className='max-w-[82%] rounded-2xl rounded-tr-sm bg-[#18181B] px-4 py-2.5 text-[15px] leading-7 break-words whitespace-pre-wrap text-white shadow-sm dark:border dark:border-[#323238] dark:bg-[#242429] dark:text-[#F4F4F5]'>
          {message.content}
        </div>
      </div>
    )
  }

  const citations = message.citations ?? []

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      toast.success('已复制回答')
    } catch {
      toast.error('复制失败,请手动选择文本')
    }
  }

  /** 一键沉淀:AI 回复存为闪念(默认不入库 RAG,可在闪念页转笔记或开启入库) */
  const handleSaveFlash = async () => {
    if (savingFlash) return
    setSavingFlash(true)
    try {
      await addFlashNote({
        content: message.content,
        noteType: 'FLASH',
        ragSync: '0',
        source: 'chat',
      })
      toast.success('已存入闪念(默认不入库,可在闪念页开启)')
    } catch {
      // 失败原因由请求拦截器统一提示
    } finally {
      setSavingFlash(false)
    }
  }

  /** P2 知识飞轮:选 Wiki 根后沉淀为 outputs/queries 草稿 */
  const handleSaveWikiToRoot = async (rootCode: string, rootName: string) => {
    if (savingWiki) return
    setSavingWiki(true)
    try {
      const title = stripMarkdownTitle(message.content).slice(0, 40)
      const res = await wikiDraft({
        content: message.content,
        title,
        rootCode,
      })
      const file = res.path.split('/').pop()
      toast.success(
        `已沉淀到「${rootName}」: outputs/queries/${file}，可在个人 Wiki 页切换该根查看`
      )
      setWikiPickOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '沉淀失败')
    } finally {
      setSavingWiki(false)
    }
  }

  /** 一键行动:AI 回复存为待办(标题取剥离 Markdown 后的前 60 字,来源标记 chat) */
  const handleSaveTask = async () => {
    if (savingTask) return
    setSavingTask(true)
    try {
      await addTask({
        title: stripMarkdownTitle(message.content, 60) || '来自对话的待办',
        content: message.content,
        status: '0',
        priority: '1',
        relType: 'chat',
      })
      toast.success('已存为待办,可在「待办」页查看')
    } catch {
      // 失败原因由请求拦截器统一提示
    } finally {
      setSavingTask(false)
    }
  }

  return (
    <div className='min-w-0'>
      <div className='mb-1.5 flex items-center gap-2 text-xs text-muted-foreground'>
        <span className='flex size-6 items-center justify-center rounded-md bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'>
          <Bot className='size-3.5' strokeWidth={1.75} />
        </span>
        <span className='font-medium text-foreground'>知识库助手</span>
        {message.refused && (
          <span className='rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-400'>
            未检索到依据 · 未调用模型
          </span>
        )}
      </div>

      {message.error ? (
        <div className='rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm leading-6 text-destructive'>
          {message.content}
        </div>
      ) : message.content ? (
        <MarkdownViewer
          content={message.content}
          className='text-[15px] text-foreground'
          citationCount={citations.length}
          renderCitation={(index) => (
            <CitationBadge index={index} citation={citations[index - 1]} />
          )}
        />
      ) : streaming ? (
        <p className='flex items-center gap-2 py-1 text-sm text-muted-foreground'>
          <Loader2 className='size-4 animate-spin' />
          正在检索与生成…
        </p>
      ) : (
        <p className='py-1 text-sm text-muted-foreground'>
          本次回答为空或未检索到可用资料。
        </p>
      )}

      <CitationPanel citations={citations} />

      {!streaming && !message.error && message.content && (
        <div className='mt-1.5 flex flex-wrap items-center gap-0.5'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => void handleCopy()}
            className='h-7 gap-1 rounded-md px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            <Copy className='size-3.5' />
            复制
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={savingFlash}
            onClick={() => void handleSaveFlash()}
            className='h-7 gap-1 rounded-md px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            <Zap className='size-3.5' />
            {savingFlash ? '保存中…' : '存为闪念'}
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={savingTask}
            onClick={() => void handleSaveTask()}
            className='h-7 gap-1 rounded-md px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            <ListTodo className='size-3.5' />
            {savingTask ? '保存中…' : '存为待办'}
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={savingWiki}
            onClick={() => setWikiPickOpen(true)}
            className='h-7 gap-1 rounded-md px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            title='选择 Wiki 根后写入 outputs/queries/ 草稿区'
          >
            <NotebookPen className='size-3.5' />
            {savingWiki ? '沉淀中…' : '沉淀 Wiki'}
          </Button>
          {canRegenerate && (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={onRegenerate}
              className='h-7 gap-1 rounded-md px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            >
              <RotateCcw className='size-3.5' />
              重新生成
            </Button>
          )}
        </div>
      )}

      <WikiRootPickDialog
        open={wikiPickOpen}
        onOpenChange={setWikiPickOpen}
        title='沉淀到 Wiki 草稿'
        description={
          <>
            将本回答写入所选根的{' '}
            <code className='rounded bg-muted px-1 text-[11px]'>outputs/queries/</code>
            。草稿默认不进检索索引；可在 Obsidian 或对话中再 compile。
          </>
        }
        confirmText='沉淀'
        loading={savingWiki}
        onConfirm={(root) => {
          void handleSaveWikiToRoot(root.code, root.name)
        }}
      />
    </div>
  )
}
