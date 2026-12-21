import { useEffect, useRef, useState } from 'react'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import { listKbSpace, kbChatStream, type KbCitation, type KbSpace } from '../../api/kb'

type Msg = {
  role: 'user' | 'assistant'
  content: string
  citations?: KbCitation[]
  error?: boolean
}

/** 知识问答：SSE 流式回答 + 引用标注（fetch 读流，Bearer 鉴权） */
export default function KbChatPage() {
  const [spaces, setSpaces] = useState<KbSpace[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [streaming, setStreaming] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    listKbSpace()
      .then((list) => {
        setSpaces(list)
        // 默认全选启用空间
        setSelected(new Set(list.filter((s) => s.status === '0').map((s) => s.id as number)))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  function toggleSpace(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function ask() {
    const q = question.trim()
    if (!q || streaming) return
    setQuestion('')
    setMessages((prev) => [...prev, { role: 'user', content: q }, { role: 'assistant', content: '' }])
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller

    const patchLast = (patch: Partial<Msg>) =>
      setMessages((prev) => {
        const next = [...prev]
        const last = next.length - 1
        next[last] = { ...next[last], ...patch }
        return next
      })

    try {
      await kbChatStream(
        q,
        [...selected],
        {
          onCitations: (list) => patchLast({ citations: list }),
          onDelta: (text) =>
            setMessages((prev) => {
              const next = [...prev]
              const last = next.length - 1
              next[last] = { ...next[last], content: next[last].content + text }
              return next
            }),
          onError: (message) => patchLast({ content: message, error: true }),
        },
        controller.signal
      )
    } catch (e) {
      patchLast({ content: String(e instanceof Error ? e.message : e), error: true })
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  return (
    <PageShell title="知识问答" description="基于所选空间的检索增强问答，回答带引用来源">
      <div className="flex h-[calc(100svh-14rem)] min-h-[420px] flex-col gap-3">
        {/* 空间选择 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">检索空间：</span>
          {spaces.length === 0 && (
            <span className="text-xs text-muted-foreground">暂无空间，请先到「空间管理」创建</span>
          )}
          {spaces.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => s.id && toggleSpace(s.id)}
              className={
                selected.has(s.id as number)
                  ? 'rounded-full border border-primary bg-primary px-2.5 py-1 text-xs text-primary-foreground'
                  : 'rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted'
              }
            >
              {s.name}
            </button>
          ))}
        </div>

        {/* 消息区 */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-4">
          {messages.length === 0 && (
            <div className="pt-10 text-center text-sm text-muted-foreground">
              输入问题开始问答；引用以 [n] 标注，可点击查看来源片段。
            </div>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex justify-start">
                <div
                  className={
                    'max-w-[85%] space-y-2 rounded-2xl border px-3 py-2 text-sm ' +
                    (m.error
                      ? 'border-destructive/30 bg-destructive/5 text-destructive'
                      : 'border-border bg-muted/40')
                  }
                >
                  {m.citations && m.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.citations.map((c) => (
                        <span
                          key={c.index}
                          className="rounded border border-border bg-background px-1.5 py-0.5 text-xs text-muted-foreground"
                          title={c.snippet}
                        >
                          [{c.index}] {c.fileName}#{c.chunkNo}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {m.content || (streaming ? '思考中…' : '')}
                  </div>
                </div>
              </div>
            )
          )}
          <div ref={bottomRef} />
        </div>

        {/* 输入区 */}
        <div className="flex gap-2">
          <Input
            placeholder="输入问题，回车发送"
            value={question}
            disabled={streaming}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) void ask()
            }}
          />
          {streaming ? (
            <Button variant="destructive" onClick={() => abortRef.current?.abort()}>
              停止
            </Button>
          ) : (
            <Button onClick={ask} disabled={!question.trim()}>
              发送
            </Button>
          )}
        </div>
      </div>
      {/* confirmDialog 占位：本页无删除操作 */}
    </PageShell>
  )
}
