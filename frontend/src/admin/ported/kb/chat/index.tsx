import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import { RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { getAiRuntimeOptions } from '@/admin/pw-api/ai-models'
import { listKbSpaces } from '@/admin/pw-api/kb'
import { useAuthStore } from '@/admin/compat/auth-store'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'
import { ModeSwitch } from '@/admin/components/layout/mode-switch'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { ChatComposer } from './components/chat-composer'
import { listWikiRoots } from '@/admin/pw-api/life'
import { ChatEmptyState } from './components/chat-empty-state'
import { ChatMessage } from './components/chat-message'
import { useKbChat } from './use-kb-chat'

const SUMMARY_PROMPT =
  '请基于当前知识库空间的核心文档，总结主要内容和关键结论，并标注引用来源。'

/** 「编译到 Wiki」卡片预填语：引导走 llm_wiki Skill 的 ingest 流程（素材粘贴在下方） */
const WIKI_COMPILE_PROMPT =
  '请按 llm_wiki 规程把下面的素材摄取（ingest）进我的个人 Wiki：先读 CLAUDE.md 与 wiki/index.md，给出将触及的页面计划，确认后写盘并更新目录与当日 log。\n\n【素材】\n'

/**
 * 工作台主视图:进入即对话。
 * 空状态下欢迎语/快捷卡片/输入框作为一组居中;发出第一条消息后
 * 输入框平滑下移吸附到底部,消息流占满剩余空间。
 */
export function WorkspaceChat() {
  const user = useAuthStore((s) => s.auth.user)
  const input = useWorkspaceStore((s) => s.workspace.draft)
  const setInput = useWorkspaceStore((s) => s.workspace.setDraft)
  const focusSignal = useWorkspaceStore((s) => s.workspace.focusSignal)
  const selectedSpaceId = useWorkspaceStore((s) => s.workspace.spaceId)
  const setSpaceId = useWorkspaceStore((s) => s.workspace.setSpaceId)
  const clearSignal = useWorkspaceStore((s) => s.workspace.clearSignal)
  const clearContext = useWorkspaceStore((s) => s.workspace.clearContext)
  const openTool = useWorkspaceStore((s) => s.workspace.openTool)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const pendingComposerRectRef = useRef<DOMRect | null>(null)
  const { messages, streaming, send, stop, clear, regenerate } = useKbChat()
  const [chatModelId, setChatModelId] = useState<number | undefined>(undefined)
  const [webSearchEnabled, setWebSearchEnabled] = useState(false)
  const isEmpty = messages.length === 0
  const wasEmptyRef = useRef(isEmpty)

  const spacesQuery = useQuery({
    queryKey: ['kbSpaces', 'options'],
    queryFn: () => listKbSpaces({ pageNum: 1, pageSize: 100, status: '0' }),
    staleTime: 60 * 1000,
  })
  const chatModelOptionsQuery = useQuery({
    queryKey: ['aiRuntimeOptions', 'kb_chat_answer'],
    queryFn: () => getAiRuntimeOptions('kb_chat_answer'),
    staleTime: 0,
  })
  const chatModelOptions = chatModelOptionsQuery.data
  const effectiveChatModelId =
    chatModelId != null &&
    (chatModelOptions?.models ?? []).some((m) => m.id === chatModelId)
      ? chatModelId
      : undefined
  const chatModels = chatModelOptions?.models ?? []
  const activeModelId =
    effectiveChatModelId ?? chatModelOptions?.defaultModelId ?? undefined
  const activeModel =
    activeModelId != null
      ? chatModels.find((m) => m.id === activeModelId)
      : undefined
  const supportsToolCalling = activeModel?.supportsToolCalling === true
  const effectiveWebSearchEnabled = webSearchEnabled && supportsToolCalling
  const webSearchDisabledReason = !chatModelOptions
    ? '模型信息加载中，暂不可开启联网搜索'
    : !activeModel
      ? '当前没有可用的对话模型'
      : !supportsToolCalling
        ? '当前模型不支持工具调用，无法开启联网搜索'
        : undefined
  const spaces = spacesQuery.data?.rows ?? []
  const wikiRootsQuery = useQuery({
    queryKey: ['wikiRoots'],
    queryFn: listWikiRoots,
    staleTime: 60_000,
  })
  const defaultWikiSpaceName =
    wikiRootsQuery.data?.find((r) => r.isDefault)?.spaceName ||
    wikiRootsQuery.data?.[0]?.spaceName ||
    '个人 Wiki'
  // 默认空间：优先默认 Wiki 根绑定的检索空间，其次第一个普通空间
  const defaultSpace =
    spaces.find((space) => space.name === defaultWikiSpaceName && (!space.internal || space.internal === '0')) ??
    spaces.find((space) => space.name === '个人 Wiki' && (!space.internal || space.internal === '0')) ??
    spaces.find((space) => !space.internal || space.internal === '0') ??
    spaces[0]
  // 默认选中第一个可用空间(派生值,避免在 effect 中 setState)
  const effectiveSpaceId = selectedSpaceId ?? defaultSpace?.id
  const currentSpace = spaces.find((space) => space.id === effectiveSpaceId)

  const clearRef = useRef(clearSignal)
  useEffect(() => {
    if (clearSignal === clearRef.current) return
    clearRef.current = clearSignal
    pendingComposerRectRef.current =
      composerRef.current?.getBoundingClientRect() ?? null
    clear()
  }, [clearSignal, clear])

  // 抽屉/输入框切换空间后清空当前对话
  const lastSpaceRef = useRef(selectedSpaceId)
  useEffect(() => {
    if (selectedSpaceId === lastSpaceRef.current) return
    lastSpaceRef.current = selectedSpaceId
    pendingComposerRectRef.current =
      composerRef.current?.getBoundingClientRect() ?? null
    clear()
  }, [selectedSpaceId, clear])

  useEffect(() => {
    if (!focusSignal) return
    textareaRef.current?.focus()
  }, [focusSignal])

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages])

  useEffect(() => () => stop(), [stop])

  // ⌘/Ctrl + N:清空当前上下文
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (event.key.toLowerCase() !== 'n') return
      event.preventDefault()
      clearContext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clearContext])

  /**
   * 空状态 ↔ 对话布局切换时,用 FLIP 让输入框在旧位置和新位置之间
   * 平滑过渡(首条消息下移吸附、清空上下文时回到居中位置)。
   */
  useLayoutEffect(() => {
    const nextEmpty = messages.length === 0
    const pending = pendingComposerRectRef.current
    pendingComposerRectRef.current = null

    if (
      pending &&
      nextEmpty !== wasEmptyRef.current &&
      composerRef.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const nextTop = composerRef.current.getBoundingClientRect().top
      const deltaY = pending.top - nextTop
      if (Math.abs(deltaY) > 1) {
        composerRef.current.animate(
          [
            { transform: `translateY(${deltaY}px)` },
            { transform: 'translateY(0)' },
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        )
      }
    }
    wasEmptyRef.current = nextEmpty
  }, [messages.length])

  const submit = (question: string) => {
    if (!effectiveSpaceId) {
      toast.error('请先选择知识库空间')
      return
    }
    const trimmed = question.trim()
    if (!trimmed || streaming) return
    pendingComposerRectRef.current =
      composerRef.current?.getBoundingClientRect() ?? null
    setInput('')
    textareaRef.current?.focus()
    void send(
      effectiveSpaceId,
      trimmed,
      effectiveChatModelId,
      effectiveWebSearchEnabled
    )
  }

  const handleModelChange = (nextModelId: number | undefined) => {
    setChatModelId(nextModelId)
    const nextActiveId =
      nextModelId ?? chatModelOptions?.defaultModelId ?? undefined
    const nextModel = chatModels.find((m) => m.id === nextActiveId)
    if (!nextModel?.supportsToolCalling) setWebSearchEnabled(false)
  }

  const handleSpaceChange = (nextId: number) => {
    if (nextId === effectiveSpaceId) return
    setChatModelId(undefined)
    const defaultModel = chatModels.find(
      (m) => m.id === chatModelOptions?.defaultModelId
    )
    if (!defaultModel?.supportsToolCalling) setWebSearchEnabled(false)
    setSpaceId(nextId)
  }

  const handleRegenerate = () => {
    if (!effectiveSpaceId) {
      toast.error('请先选择知识库空间')
      return
    }
    regenerate(
      effectiveSpaceId,
      effectiveChatModelId,
      effectiveWebSearchEnabled
    )
  }

  let lastAssistantId: string | undefined
  messages.forEach((message) => {
    if (message.role === 'assistant') lastAssistantId = message.id
  })

  return (
    <div className='flex h-svh min-h-0 flex-col bg-background text-foreground'>
      <div className='flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden'>
        <SidebarTrigger className='text-muted-foreground' />
        <span className='text-sm font-medium'>AI 知识工作台</span>
        <ThemeSwitch />
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='ms-auto size-8 text-muted-foreground'
          onClick={() => clearContext()}
          aria-label='清空上下文'
        >
          <RotateCcw className='size-4' strokeWidth={1.75} />
        </Button>
        <ModeSwitch target='console' />
      </div>

      <div className='hidden h-14 shrink-0 items-center justify-between px-4 md:flex'>
        <SidebarTrigger
          variant='outline'
          aria-label='展开或收起侧边栏'
          className='size-8 rounded-lg border-border bg-background text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
        />
        <div className='flex items-center gap-1'>
          <ThemeSwitch />
          <ModeSwitch target='console' />
        </div>
      </div>

      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col',
          isEmpty && 'justify-center'
        )}
      >
        <div
          ref={scrollRef}
          className={cn(
            'min-h-0',
            isEmpty
              ? 'max-h-full shrink-0 overflow-y-auto'
              : 'flex-1 overflow-y-auto'
          )}
        >
          <div className='mx-auto w-full max-w-[840px] px-4 py-6 sm:px-6'>
            {isEmpty ? (
              <ChatEmptyState
                nickname={user?.nickname}
                username={user?.username}
                spaceName={currentSpace?.name}
                canSummarize={Boolean(effectiveSpaceId)}
                onSummarize={() => submit(SUMMARY_PROMPT)}
                onOpenPrompts={() => openTool('prompt')}
                onOpenKb={() => openTool('kb')}
                onCompileWiki={() => {
                  setInput(WIKI_COMPILE_PROMPT)
                  // 等受控输入渲染后聚焦输入框，方便直接粘贴素材
                  requestAnimationFrame(() => textareaRef.current?.focus())
                }}
              />
            ) : (
              <div className='space-y-8'>
                {messages.map((message) => (
                  <ChatMessage
                    key={message.id}
                    message={message}
                    streaming={streaming}
                    canRegenerate={message.id === lastAssistantId && !streaming}
                    onRegenerate={handleRegenerate}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div ref={composerRef} className='shrink-0 px-4 pb-4 sm:px-6'>
          <div className='mx-auto w-full max-w-[840px]'>
            {spaces.length === 0 && !spacesQuery.isLoading && (
              <p className='mb-2 text-center text-xs text-muted-foreground'>
                还没有可用的知识库空间，请先
                <Link
                  to='/kb/space'
                  className='mx-1 font-medium text-primary underline underline-offset-4'
                >
                  创建空间并上传文档
                </Link>
                。
              </p>
            )}
            <ChatComposer
              value={input}
              onValueChange={setInput}
              onSubmit={() => submit(input)}
              onStop={stop}
              streaming={streaming}
              spaces={spaces}
              spacesLoading={spacesQuery.isLoading}
              spaceId={effectiveSpaceId}
              onSpaceChange={handleSpaceChange}
              textareaRef={textareaRef}
              modelOptions={chatModelOptions}
              selectedModelId={effectiveChatModelId}
              onModelChange={handleModelChange}
              webSearchEnabled={effectiveWebSearchEnabled}
              webSearchDisabledReason={webSearchDisabledReason}
              onWebSearchChange={setWebSearchEnabled}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
