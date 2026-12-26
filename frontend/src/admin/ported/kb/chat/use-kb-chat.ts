import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { streamKbChat } from '@/admin/pw-api/kb'
import type { KbChatHistory, KbCitation } from '@/admin/pw-api/types'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: KbCitation[]
  refused?: boolean
  error?: boolean
}

/**
 * 知识库问答状态管理:消息列表、流式增量、停止/清空、重新生成,
 * 请求仅携带最近 3 轮有效上下文。
 */
export function useKbChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const idRef = useRef(0)

  const nextId = () => `${Date.now()}-${++idRef.current}`

  const stop = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setStreaming(false)
  }, [])

  const clear = useCallback(() => {
    stop()
    setMessages([])
  }, [stop])

  /** 公共流式执行:baseMessages 决定历史上下文与是否重复追加用户消息 */
  const run = useCallback(
    async (
      spaceId: number,
      question: string,
      baseMessages: ChatMessage[],
      appendUser: boolean,
      modelId?: number,
      enableWebSearch = false
    ) => {
      const trimmed = question.trim()
      if (!trimmed || streaming) return

      // 最近 6 条正常消息(3 轮);拒答/错误消息不参与改写。
      // 重新生成时 baseMessages 末尾是当前问题,不能重复传给改写器。
      const historySource = appendUser
        ? baseMessages
        : baseMessages.slice(0, -1)
      const history: KbChatHistory[] = historySource
        .filter(
          (message) =>
            !message.error && !message.refused && message.content.trim()
        )
        .slice(-6)
        .map((message) => ({
          role: message.role,
          content: message.content,
        }))

      const assistantId = nextId()
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        citations: [],
      }

      if (appendUser) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'user', content: trimmed },
          assistantMessage,
        ])
      } else {
        // 重新生成:丢弃最后一条回答,保留对应问题
        setMessages([...baseMessages, assistantMessage])
      }
      setStreaming(true)

      const controller = new AbortController()
      abortRef.current = controller
      const updateAssistant = (
        patch: (message: ChatMessage) => ChatMessage
      ) => {
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId ? patch(message) : message
          )
        )
      }

      try {
        await streamKbChat(
          {
            spaceId,
            question: trimmed,
            history,
            modelId,
            enableWebSearch,
            signal: controller.signal,
          },
          {
            onCitations: (citations) =>
              updateAssistant((message) => ({ ...message, citations })),
            onDelta: (content) =>
              updateAssistant((message) => ({
                ...message,
                content: message.content + content,
              })),
            onDone: (refused) =>
              updateAssistant((message) => ({ ...message, refused })),
            onError: (message) => {
              updateAssistant((assistant) => ({
                ...assistant,
                content: message,
                error: true,
              }))
              toast.error(message)
            },
          }
        )
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
        const message =
          error instanceof Error ? error.message : '问答请求失败,请稍后重试'
        updateAssistant((assistant) => ({
          ...assistant,
          content: message,
          error: true,
        }))
        toast.error(message)
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
          setStreaming(false)
        }
      }
    },
    [streaming]
  )

  const send = useCallback(
    async (
      spaceId: number,
      question: string,
      modelId?: number,
      enableWebSearch = false
    ) => {
      await run(spaceId, question, messages, true, modelId, enableWebSearch)
    },
    [messages, run]
  )

  /** 重新生成最后一条回答(复用最后一条用户问题) */
  const regenerate = useCallback(
    (spaceId: number, modelId?: number, enableWebSearch = false) => {
      let lastUserIndex = -1
      messages.forEach((message, index) => {
        if (message.role === 'user') lastUserIndex = index
      })
      if (lastUserIndex < 0) return
      const base = messages.slice(0, lastUserIndex + 1)
      void run(
        spaceId,
        messages[lastUserIndex].content,
        base,
        false,
        modelId,
        enableWebSearch
      )
    },
    [messages, run]
  )

  return { messages, streaming, send, stop, clear, regenerate }
}
