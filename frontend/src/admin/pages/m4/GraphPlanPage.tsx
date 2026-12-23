import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import {
  createPlanSession,
  generatePlanGraph,
  getPlanSession,
  listPlanSessions,
  submitPlanAnswers,
  type ClarifyQuestion,
  type GraphPlanSession,
  type GraphPlanSummary,
} from '../../api/graph-plan'

const STATUS: Record<string, { text: string; cls: string }> = {
  NEED_INFO: { text: '待澄清', cls: 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400' },
  READY: { text: '草案就绪', cls: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  GENERATED: { text: '已生成图谱', cls: 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-400' },
}

/** 一轮问答的回答草稿 */
type AnswerDraft = Record<string, { selected: string[]; custom: string }>

/** 图谱规划（多轮澄清）：描述需求 → AI 追问 1-3 轮 → 草案就绪 → 一键生成知识图谱 */
export default function GraphPlanPage() {
  const nav = useNavigate()
  const [sessions, setSessions] = useState<GraphPlanSummary[]>([])
  const [current, setCurrent] = useState<GraphPlanSession | null>(null)
  const [goal, setGoal] = useState('')
  const [drafts, setDrafts] = useState<AnswerDraft>({})
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await listPlanSessions())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  async function open(id: number) {
    setErr('')
    try {
      const s = await getPlanSession(id)
      setCurrent(s)
      initDrafts(s)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  function initDrafts(s: GraphPlanSession) {
    const d: AnswerDraft = {}
    const last = s.rounds[s.rounds.length - 1]
    if (s.status === 'NEED_INFO' && last) {
      for (const q of last.questions) d[q.key] = { selected: [], custom: '' }
    }
    setDrafts(d)
  }

  async function onCreate() {
    if (!goal.trim()) {
      setErr('请先描述你的规划需求')
      return
    }
    setBusy(true)
    setErr('')
    setMsg('AI 分析需求中…')
    try {
      const s = await createPlanSession(goal.trim())
      setCurrent(s)
      setGoal('')
      initDrafts(s)
      setMsg('')
      loadSessions()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
      setMsg('')
    } finally {
      setBusy(false)
    }
  }

  async function onSubmitAnswers() {
    if (!current) return
    const round = current.clarifyRound + 1
    const answers = Object.entries(drafts).map(([questionKey, d]) => ({
      questionKey,
      selectedOptions: d.selected,
      customText: d.custom,
    }))
    const allEmpty = answers.every((a) => !a.selectedOptions?.length && !a.customText?.trim())
    if (allEmpty) {
      setErr('请选择推荐选项或填写自定义回答')
      return
    }
    setBusy(true)
    setErr('')
    setMsg('AI 分析回答中…')
    try {
      const s = await submitPlanAnswers(current.id, round, answers)
      setCurrent(s)
      initDrafts(s)
      setMsg('')
      loadSessions()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
      setMsg('')
    } finally {
      setBusy(false)
    }
  }

  async function onGenerate() {
    if (!current) return
    setBusy(true)
    setErr('')
    setMsg('生成知识图谱中…')
    try {
      const s = await generatePlanGraph(current.id)
      setCurrent(s)
      setMsg('')
      if (s.graphId) nav(`/admin/mind/graph/${s.graphId}`)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
      setMsg('')
    } finally {
      setBusy(false)
    }
  }

  /** 当前待回答的问题（NEED_INFO 最后一轮） */
  const pendingQuestions: ClarifyQuestion[] =
    current && current.status === 'NEED_INFO' && current.rounds.length > 0
      ? current.rounds[current.rounds.length - 1].questions ?? []
      : []

  return (
    <PageShell
      title="图谱规划"
      description="对话式澄清需求（最多 3 轮追问），AI 生成主轴图谱草案并一键落库"
      actions={
        current ? (
          <Button size="sm" variant="outline" onClick={() => setCurrent(null)}>
            ← 会话列表
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {!current && (
          <>
            {/* 新建会话 */}
            <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">想学什么 / 规划什么？</h3>
              <textarea
                className="min-h-[80px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
                placeholder="例如：我想系统学习 Spring AI，三个月内做出一个 RAG 问答机器人；每天能投入 1-2 小时，喜欢动手项目…"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
              <div className="flex justify-end">
                <Button onClick={onCreate} disabled={busy}>
                  {busy ? '分析中…' : '开始规划'}
                </Button>
              </div>
            </div>

            {/* 会话列表 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {sessions.map((s) => {
                const st = STATUS[s.status] ?? { text: s.status, cls: '' }
                return (
                  <div
                    key={s.id}
                    className="cursor-pointer rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/40"
                    onClick={() => open(s.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-1 font-semibold">{s.title || '未命名规划'}</span>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${st.cls}`}>{st.text}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{s.goal}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {s.updateTime ? new Date(s.updateTime).toLocaleString('zh-CN', { hour12: false }) : ''}
                    </p>
                  </div>
                )
              })}
              {sessions.length === 0 && (
                <div className="col-span-full rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  暂无规划会话，先描述一个需求
                </div>
              )}
            </div>
          </>
        )}

        {current && (
          <div className="space-y-4">
            {/* 会话头 */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-4">
              <span className="font-semibold">{current.title || '未命名规划'}</span>
              <span
                className={`rounded border px-1.5 py-0.5 text-xs ${STATUS[current.status]?.cls ?? ''}`}
              >
                {STATUS[current.status]?.text ?? current.status}
              </span>
              <span className="text-xs text-muted-foreground">
                澄清轮数 {current.clarifyRound}/{current.maxRounds}
              </span>
              {current.status !== 'GENERATED' && (
                <span className="ms-auto text-xs text-muted-foreground">需求：{current.goal}</span>
              )}
              {current.graphId && (
                <Button
                  size="sm"
                  variant="outline"
                  className="ms-auto"
                  onClick={() => nav(`/admin/mind/graph/${current.graphId}`)}
                >
                  打开已生成的图谱
                </Button>
              )}
            </div>

            {/* 问答历史 */}
            <div className="space-y-3">
              {current.rounds.map((r) => (
                <div key={r.round} className="space-y-2">
                  {r.reply && (
                    <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm">
                      <span className="font-medium text-sky-700 dark:text-sky-400">AI：</span>
                      {r.reply}
                    </div>
                  )}
                  {(r.questions ?? []).map((q) => {
                    const answered = (r.answers ?? []).find((a) => a.questionKey === q.key)
                    return (
                      <div key={q.key} className="rounded-xl border border-border bg-card p-3">
                        <p className="text-sm font-medium">{q.question}</p>
                        {answered ? (
                          <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                            你的回答：{[...(answered.selectedOptions ?? []), answered.customText]
                              .filter(Boolean)
                              .join('；')}
                          </p>
                        ) : (
                          <AnswerEditor
                            q={q}
                            value={drafts[q.key]}
                            disabled={busy || current.status !== 'NEED_INFO'}
                            onChange={(v) => setDrafts((d) => ({ ...d, [q.key]: v }))}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>

            {/* 本轮回答提交 */}
            {current.status === 'NEED_INFO' && pendingQuestions.length > 0 && (
              <div className="flex justify-end">
                <Button onClick={onSubmitAnswers} disabled={busy}>
                  {busy ? '思考中…' : `提交第 ${current.clarifyRound + 1} 轮回答`}
                </Button>
              </div>
            )}

            {/* READY → 生成 */}
            {current.status === 'READY' && (
              <div className="space-y-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  草案已就绪：{current.plan?.title}
                </h3>
                {current.plan?.description && (
                  <p className="text-xs text-muted-foreground">{current.plan.description}</p>
                )}
                {(current.plan?.assumptions?.length ?? 0) > 0 && (
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium">采用的默认假设：</p>
                    <ul className="list-disc ps-4">
                      {(current.plan?.assumptions ?? []).map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex justify-end">
                  <Button onClick={onGenerate} disabled={busy}>
                    {busy ? '生成中…' : '生成知识图谱'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </PageShell>
  )
}

/** 单个问题的作答控件：推荐选项（多选）+ 自定义补充 */
function AnswerEditor({
  q,
  value,
  disabled,
  onChange,
}: {
  q: ClarifyQuestion
  value?: { selected: string[]; custom: string }
  disabled?: boolean
  onChange: (v: { selected: string[]; custom: string }) => void
}) {
  const v = value ?? { selected: [], custom: '' }
  const customRef = useRef<HTMLInputElement>(null)
  const toggle = (opt: string) => {
    const selected = v.selected.includes(opt)
      ? v.selected.filter((x) => x !== opt)
      : [...v.selected, opt]
    onChange({ ...v, selected })
  }
  return (
    <div className="mt-2 space-y-2">
      {(q.options ?? []).map((opt) => {
        const on = v.selected.includes(opt)
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => toggle(opt)}
            className={
              on
                ? 'rounded-lg border border-primary bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary'
                : 'rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted'
            }
          >
            {on ? '✓ ' : ''}
            {opt}
          </button>
        )
      })}
      {(
        <input
          ref={customRef}
          className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
          placeholder="自定义补充（可选）"
          value={v.custom}
          disabled={disabled}
          onChange={(e) => onChange({ ...v, custom: e.target.value })}
        />
      )}
    </div>
  )
}
