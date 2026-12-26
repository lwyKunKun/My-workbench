import { useState } from 'react'
import { ArrowRight, Loader2, Sparkles } from 'lucide-react'
import { cn } from '@/admin/pw-lib/utils'
import { Alert, AlertDescription } from '@/admin/components/ui/alert'
import { Button } from '@/admin/components/ui/button'
import { Textarea } from '@/admin/components/ui/textarea'

const GOAL_MAX = 2000

const EXAMPLES = [
  '帮我规划学习 Spring AI 的路线',
  '梳理前端工程化需要掌握的知识体系',
  '制定三个月的数据分析入门计划',
]

interface PlanIntroProps {
  loading: boolean
  error?: string | null
  onCreate: (goal: string) => void
}

/**
 * 规划入口:输入一个模糊需求,由 AI 判断是否需要追问或直接给出计划。
 */
export function PlanIntro({ loading, error, onCreate }: PlanIntroProps) {
  const [goal, setGoal] = useState('')
  const canSubmit = goal.trim().length > 0 && !loading

  const submit = () => {
    if (!canSubmit) return
    onCreate(goal.trim())
  }

  return (
    <div className='mx-auto flex w-full max-w-3xl flex-col gap-4'>
      <section className='rounded-2xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-7 dark:shadow-none'>
        <div className='flex items-start gap-3.5'>
          <div className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#123c30]/[0.07] text-[#123c30] dark:bg-emerald-300/10 dark:text-emerald-200'>
            <Sparkles className='size-5' />
          </div>
          <div className='space-y-1'>
            <h3 className='text-base font-semibold tracking-tight'>
              从一个模糊的想法开始
            </h3>
            <p className='text-sm leading-6 text-muted-foreground'>
              描述你想学习、梳理或规划的主题。信息不足时 AI
              会先追问关键问题，确认后再生成可继续编辑的主轴知识图谱。
            </p>
          </div>
        </div>

        <div className='mt-6 rounded-xl border border-border bg-background/60 transition-[border-color,box-shadow] focus-within:border-[#123c30]/50 focus-within:ring-2 focus-within:ring-[#123c30]/10 dark:focus-within:border-emerald-300/40 dark:focus-within:ring-emerald-300/10'>
          <Textarea
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            disabled={loading}
            maxLength={GOAL_MAX}
            rows={5}
            autoFocus
            aria-label='规划需求'
            placeholder='例如：帮我规划学习 Spring AI 的路线…'
            className='[field-sizing:fixed] min-h-32 resize-none border-0 bg-transparent px-4 pt-3.5 text-[15px] leading-7 shadow-none focus-visible:ring-0 dark:bg-transparent'
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                (event.metaKey || event.ctrlKey) &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault()
                submit()
              }
            }}
          />
          <div className='flex items-center justify-between gap-3 px-3 pb-3'>
            <span className='pl-1 text-xs text-muted-foreground'>
              Ctrl / ⌘ + Enter 提交
            </span>
            <div className='flex items-center gap-3'>
              {goal.length > 0 && (
                <span className='text-[11px] text-muted-foreground tabular-nums'>
                  {goal.length}/{GOAL_MAX}
                </span>
              )}
              <Button
                type='button'
                size='sm'
                className='gap-1.5 bg-[#123c30] text-[#f7f3e8] hover:bg-[#1b5141]'
                disabled={!canSubmit}
                onClick={submit}
              >
                {loading ? (
                  <Loader2 className='size-3.5 animate-spin' />
                ) : (
                  <ArrowRight className='size-3.5' />
                )}
                {loading ? '正在评估需求…' : '开始规划'}
              </Button>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant='destructive' className='mt-4'>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className='mt-4 flex flex-wrap items-center gap-2'>
          <span className='text-xs text-muted-foreground'>试试：</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type='button'
              disabled={loading}
              onClick={() => setGoal(example)}
              className={cn(
                'rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition-colors',
                'hover:border-[#123c30]/30 hover:bg-[#123c30]/[0.04] hover:text-foreground',
                'disabled:cursor-not-allowed disabled:opacity-50',
                'dark:hover:border-emerald-300/25 dark:hover:bg-emerald-300/[0.06]'
              )}
            >
              {example}
            </button>
          ))}
        </div>
      </section>

      <p className='text-center text-xs leading-5 text-muted-foreground'>
        信息不足时最多追问 3
        轮；达到上限后会按合理默认假设直接生成计划，并在预览中列出假设。
      </p>
    </div>
  )
}
