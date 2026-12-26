import { useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleHelp,
  Loader2,
  MessageSquareText,
  Sparkles,
} from 'lucide-react'
import type {
  GraphPlanAnswerPayload,
  GraphPlanRound,
  GraphPlanSession,
} from '@/admin/pw-api/graph-plan'
import { cn } from '@/admin/pw-lib/utils'
import { Alert, AlertDescription } from '@/admin/components/ui/alert'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { formatAnswerText, pendingRound } from '../lib'

interface AnswerDraft {
  selected: string[]
  customText: string
}

interface PlanConversationProps {
  session: GraphPlanSession
  submitting: boolean
  error?: string | null
  onSubmit: (round: number, answers: GraphPlanAnswerPayload['answers']) => void
  onRestart: () => void
}

function initialDrafts(
  round: GraphPlanRound | null
): Record<string, AnswerDraft> {
  const drafts: Record<string, AnswerDraft> = {}
  for (const question of round?.questions ?? []) {
    drafts[question.key] = { selected: [], customText: '' }
  }
  return drafts
}

function AnsweredRound({ round }: { round: GraphPlanRound }) {
  const answerByKey = new Map(
    (round.answers ?? []).map((answer) => [answer.questionKey, answer])
  )
  return (
    <section className='rounded-2xl border border-border/70 bg-muted/20 px-4 py-3.5'>
      <div className='flex items-center gap-2 text-[11px] font-medium tracking-wide text-muted-foreground'>
        <MessageSquareText className='size-3.5' />第 {round.round} 轮 · 已确认
      </div>
      {round.reply && (
        <p className='mt-2 text-sm leading-6 text-muted-foreground'>
          {round.reply}
        </p>
      )}
      <div className='mt-3 space-y-2.5'>
        {round.questions.map((question) => {
          const answer = answerByKey.get(question.key)
          const text = answer
            ? formatAnswerText(answer.selectedOptions, answer.customText)
            : ''
          return (
            <div key={question.key} className='space-y-1'>
              <p className='text-sm leading-6 font-medium'>
                {question.question}
              </p>
              <p className='text-sm leading-6 text-muted-foreground'>
                {text || '—'}
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/**
 * 需求澄清视图:展示已确认的问答历史 + 当前轮问题卡片(推荐选项 Tag + 自定义输入)。
 */
export function PlanConversation({
  session,
  submitting,
  error,
  onSubmit,
  onRestart,
}: PlanConversationProps) {
  const pending = pendingRound(session)
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>(() =>
    initialDrafts(pending)
  )

  if (!pending) return null

  const questions = pending.questions
  const isAnswered = (draft: AnswerDraft | undefined) =>
    Boolean(draft && (draft.selected.length > 0 || draft.customText.trim()))
  const answeredCount = questions.filter((question) =>
    isAnswered(drafts[question.key])
  ).length
  const allAnswered = answeredCount === questions.length
  const isLastRound = pending.round >= session.maxRounds
  const answeredRounds = session.rounds.filter((round) => round.answers != null)

  const toggleOption = (questionKey: string, option: string) => {
    setDrafts((prev) => {
      const current = prev[questionKey] ?? { selected: [], customText: '' }
      const selected = current.selected.includes(option)
        ? current.selected.filter((value) => value !== option)
        : [...current.selected, option]
      return { ...prev, [questionKey]: { ...current, selected } }
    })
  }

  const setCustomText = (questionKey: string, customText: string) => {
    setDrafts((prev) => {
      const current = prev[questionKey] ?? { selected: [], customText: '' }
      return { ...prev, [questionKey]: { ...current, customText } }
    })
  }

  const submit = () => {
    if (!allAnswered || submitting) return
    onSubmit(
      pending.round,
      questions.map((question) => {
        const draft = drafts[question.key] ?? { selected: [], customText: '' }
        return {
          questionKey: question.key,
          selectedOptions: draft.selected,
          customText: draft.customText.trim() || undefined,
        }
      })
    )
  }

  return (
    <div className='space-y-4'>
      <section className='rounded-2xl border border-border/80 bg-card px-5 py-4'>
        <div className='flex items-center gap-2 text-[11px] font-medium tracking-wide text-muted-foreground'>
          <MessageSquareText className='size-3.5' />
          你的需求
        </div>
        <p className='mt-2 text-sm leading-6 text-foreground'>{session.goal}</p>
      </section>

      {answeredRounds.length > 0 && (
        <div className='space-y-3'>
          {answeredRounds.map((round) => (
            <AnsweredRound key={round.round} round={round} />
          ))}
        </div>
      )}

      <section className='rounded-2xl border border-border/80 bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6 dark:shadow-none'>
        <div className='flex items-start gap-3'>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#123c30]/[0.07] text-[#123c30] dark:bg-emerald-300/10 dark:text-emerald-200'>
            <Sparkles className='size-4' />
          </div>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <h3 className='text-sm font-semibold'>AI 想先确认几件事</h3>
              <span className='rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] text-muted-foreground'>
                追问 {pending.round}/{session.maxRounds}
              </span>
            </div>
            {pending.reply && (
              <p className='mt-1.5 text-sm leading-6 text-muted-foreground'>
                {pending.reply}
              </p>
            )}
            {isLastRound && (
              <p className='mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground'>
                这是最后一轮确认。提交后将不再追问，AI
                会结合已有回答与合理默认假设直接生成计划。
              </p>
            )}
          </div>
        </div>

        <div className='mt-5 space-y-3.5'>
          {questions.map((question, index) => {
            const draft = drafts[question.key] ?? {
              selected: [],
              customText: '',
            }
            const answered = isAnswered(draft)
            const showCustom =
              question.allowCustom !== false || question.options.length === 0
            return (
              <div
                key={question.key}
                className={cn(
                  'rounded-xl border px-4 py-3.5 transition-colors',
                  answered
                    ? 'border-[#123c30]/25 bg-[#123c30]/[0.025] dark:border-emerald-300/20 dark:bg-emerald-300/[0.04]'
                    : 'border-border/80 bg-background/40'
                )}
              >
                <div className='flex items-start gap-2.5'>
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium',
                      answered
                        ? 'bg-[#123c30] text-[#f7f3e8] dark:bg-emerald-300/20 dark:text-emerald-100'
                        : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {answered ? (
                      <Check className='size-3' strokeWidth={2.25} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='text-sm leading-6 font-medium'>
                      {question.question}
                    </p>

                    {question.options.length > 0 && (
                      <div className='mt-3 flex flex-wrap gap-2'>
                        {question.options.map((option) => {
                          const selected = draft.selected.includes(option)
                          return (
                            <button
                              key={option}
                              type='button'
                              disabled={submitting}
                              aria-pressed={selected}
                              onClick={() => toggleOption(question.key, option)}
                              className={cn(
                                'rounded-full border px-3 py-1 text-xs leading-5 transition-colors',
                                'disabled:cursor-not-allowed disabled:opacity-60',
                                selected
                                  ? 'border-[#123c30] bg-[#123c30] text-[#f7f3e8] dark:border-emerald-300/50 dark:bg-emerald-300/15 dark:text-emerald-100'
                                  : 'border-border bg-card text-foreground hover:border-[#123c30]/35 hover:bg-[#123c30]/[0.04] dark:hover:border-emerald-300/30 dark:hover:bg-emerald-300/[0.06]'
                              )}
                            >
                              {option}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {showCustom && (
                      <Input
                        value={draft.customText}
                        disabled={submitting}
                        maxLength={1000}
                        aria-label={`${question.question}的自定义回答`}
                        placeholder={
                          question.options.length > 0
                            ? '其他补充（选填）'
                            : '请输入你的回答'
                        }
                        onChange={(event) =>
                          setCustomText(question.key, event.target.value)
                        }
                        className='mt-3 h-9 bg-card text-sm'
                      />
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {error && (
          <Alert variant='destructive' className='mt-4'>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className='mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4'>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <CircleHelp className='size-3.5' />
            {allAnswered
              ? '已回答全部问题'
              : `还有 ${questions.length - answeredCount} 个问题待回答`}
          </div>
          <div className='flex items-center gap-2'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={submitting}
              onClick={onRestart}
            >
              重新开始
            </Button>
            <Button
              type='button'
              size='sm'
              disabled={!allAnswered || submitting}
              onClick={submit}
              className='gap-1.5 bg-[#123c30] text-[#f7f3e8] hover:bg-[#1b5141]'
            >
              {submitting ? (
                <Loader2 className='size-3.5 animate-spin' />
              ) : (
                <ArrowRight className='size-3.5' />
              )}
              {submitting ? 'AI 正在整理…' : '提交回答'}
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
