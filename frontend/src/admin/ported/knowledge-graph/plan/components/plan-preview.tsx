import { useState } from 'react'
import { Link } from '@/admin/compat/router'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  Loader2,
  Network,
  Sparkles,
} from 'lucide-react'
import type { GraphPlanSession, PlanBranch, PlanSpine } from '@/admin/pw-api/graph-plan'
import { cn } from '@/admin/pw-lib/utils'
import { Alert, AlertDescription } from '@/admin/components/ui/alert'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { NoteMarkdown } from '@/admin/components/note-markdown'
import { countPlanNodes, PLAN_STATUS_LABEL } from '../lib'

function TagList({ tags }: { tags: string[] }) {
  if (!tags?.length) return null
  return (
    <div className='mt-2 flex flex-wrap gap-1.5'>
      {tags.map((tag) => (
        <span
          key={tag}
          className='rounded-full border border-border/80 bg-background px-2 py-0.5 text-[11px] leading-4 text-muted-foreground'
        >
          #{tag}
        </span>
      ))}
    </div>
  )
}

function ExpandableContent({ content }: { content: string }) {
  const [open, setOpen] = useState(false)
  if (!content?.trim()) return null
  return (
    <div className='mt-2'>
      <button
        type='button'
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className='inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none'
      >
        <ChevronDown
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
        />
        {open ? '收起正文' : '查看正文'}
      </button>
      {open && (
        <div className='mt-2 rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 text-sm'>
          <NoteMarkdown content={content} />
        </div>
      )}
    </div>
  )
}

function BranchTree({
  branches,
  depth = 0,
}: {
  branches: PlanBranch[]
  depth?: number
}) {
  if (!branches?.length) return null
  return (
    <div
      className={cn(
        'space-y-2',
        depth > 0 && 'ml-2 border-l border-border/70 pl-3'
      )}
    >
      {branches.map((branch, index) => (
        <div
          key={`${branch.title}-${index}`}
          className={cn(
            'rounded-xl border border-border/70 px-3.5 py-3',
            depth === 0 ? 'bg-muted/20' : 'bg-card/70'
          )}
        >
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='text-sm leading-5 font-medium'>
              {branch.title}
            </span>
            {branch.category && (
              <Badge
                variant='outline'
                className='rounded-full px-2 py-0 text-[10px] font-normal text-muted-foreground'
              >
                {branch.category}
              </Badge>
            )}
          </div>
          {branch.summary && (
            <p className='mt-1 text-xs leading-5 text-muted-foreground'>
              {branch.summary}
            </p>
          )}
          <TagList tags={branch.tags} />
          <ExpandableContent content={branch.content} />
          <BranchTree branches={branch.children ?? []} depth={depth + 1} />
        </div>
      ))}
    </div>
  )
}

function SpineSection({ spine, index }: { spine: PlanSpine; index: number }) {
  return (
    <section className='rounded-2xl border border-border/80 bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
      <div className='flex items-start gap-3'>
        <span className='inline-flex shrink-0 items-center rounded-full border border-[#123c30]/15 bg-[#123c30]/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#123c30] dark:border-emerald-300/15 dark:bg-emerald-300/10 dark:text-emerald-200'>
          {spine.badgeText || `第 ${index + 1} 阶段`}
        </span>
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <h3 className='text-base leading-6 font-semibold tracking-tight'>
              {spine.title}
            </h3>
            {spine.highlighted && (
              <span className='rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300'>
                起点
              </span>
            )}
          </div>
          {spine.summary && (
            <p className='mt-1 text-sm leading-6 text-muted-foreground'>
              {spine.summary}
            </p>
          )}
          <TagList tags={spine.tags} />
          <ExpandableContent content={spine.content} />
          <div className='mt-4'>
            <p className='text-[11px] font-medium tracking-wide text-muted-foreground'>
              分支路线
            </p>
            <div className='mt-2'>
              <BranchTree branches={spine.branches ?? []} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

interface PlanPreviewProps {
  session: GraphPlanSession
  generating: boolean
  error?: string | null
  onGenerate: () => void
  onRestart: () => void
}

/**
 * READY / GENERATED 视图:结构化计划预览 + 生成/打开图谱操作区。
 */
export function PlanPreview({
  session,
  generating,
  error,
  onGenerate,
  onRestart,
}: PlanPreviewProps) {
  const plan = session.plan
  if (!plan) return null

  const generated = session.status === 'GENERATED' && session.graphId != null
  const answeredRounds = session.rounds.filter(
    (round) => round.answers != null
  ).length
  const nodeCount = countPlanNodes(plan)

  return (
    <div className='space-y-4'>
      <section className='rounded-2xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div className='flex min-w-0 items-start gap-3.5'>
            <div className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#123c30]/[0.07] text-[#123c30] dark:bg-emerald-300/10 dark:text-emerald-200'>
              {generated ? (
                <CheckCircle2 className='size-5' />
              ) : (
                <Network className='size-5' />
              )}
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <Badge
                  variant='outline'
                  className='rounded-full px-2.5 py-0.5 text-[11px] font-normal'
                >
                  {PLAN_STATUS_LABEL[session.status]}
                </Badge>
                <span className='text-[11px] text-muted-foreground'>
                  {answeredRounds > 0
                    ? `基于 ${answeredRounds} 轮澄清生成`
                    : '直接生成'}
                </span>
              </div>
              <h3 className='mt-2 text-xl leading-7 font-semibold tracking-tight'>
                {plan.title}
              </h3>
              {plan.description && (
                <p className='mt-1.5 text-sm leading-6 text-muted-foreground'>
                  {plan.description}
                </p>
              )}
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground'>
            <span className='rounded-full border border-border bg-background px-2.5 py-0.5'>
              {plan.spines.length} 个阶段
            </span>
            <span className='rounded-full border border-border bg-background px-2.5 py-0.5'>
              {nodeCount} 个节点
            </span>
          </div>
        </div>

        {plan.assumptions?.length > 0 && (
          <div className='mt-5 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-amber-950 dark:border-amber-300/20 dark:bg-amber-300/[0.06] dark:text-amber-100'>
            <div className='flex items-center gap-1.5 text-xs font-medium'>
              <Lightbulb className='size-3.5' />
              生成时采用的默认假设
            </div>
            <ul className='mt-1.5 list-disc space-y-1 pl-5 text-xs leading-5 text-amber-900/85 dark:text-amber-100/80'>
              {plan.assumptions.map((assumption, index) => (
                <li key={`${assumption}-${index}`}>{assumption}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className='space-y-4'>
        {plan.spines.map((spine, index) => (
          <SpineSection
            key={`${spine.title}-${index}`}
            spine={spine}
            index={index}
          />
        ))}
      </div>

      <section className='rounded-2xl border border-border/80 bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
        {generated ? (
          <div className='flex flex-wrap items-center justify-between gap-4'>
            <div className='flex items-center gap-2.5'>
              <CheckCircle2 className='size-5 shrink-0 text-emerald-600 dark:text-emerald-400' />
              <div>
                <p className='text-sm font-medium'>已生成知识图谱</p>
                <p className='mt-0.5 text-xs text-muted-foreground'>
                  可在画布中继续调整阶段、分支与正文，或回到图谱列表查看全部图谱。
                </p>
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={onRestart}
              >
                重新规划
              </Button>
              <Button asChild variant='outline' size='sm' className='gap-1.5'>
                <Link to='/knowledge-graph'>图谱列表</Link>
              </Button>
              <Button
                asChild
                size='sm'
                className='gap-1.5 bg-[#123c30] text-[#f7f3e8] hover:bg-[#1b5141]'
              >
                <Link
                  to='/knowledge-graph/$graphId'
                  params={{ graphId: String(session.graphId) }}
                >
                  打开画布
                  <ArrowRight className='size-3.5' />
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className='flex flex-wrap items-center justify-between gap-4'>
            <div>
              <p className='text-sm font-medium'>确认计划后生成知识图谱</p>
              <p className='mt-0.5 text-xs leading-5 text-muted-foreground'>
                阶段与分支会写入知识图谱；生成后仍可在画布中继续编辑。
              </p>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={generating}
                onClick={onRestart}
              >
                重新规划
              </Button>
              <Button
                type='button'
                size='sm'
                disabled={generating}
                onClick={onGenerate}
                className='gap-1.5 bg-[#123c30] text-[#f7f3e8] hover:bg-[#1b5141]'
              >
                {generating ? (
                  <Loader2 className='size-3.5 animate-spin' />
                ) : (
                  <Sparkles className='size-3.5' />
                )}
                {generating ? '正在生成图谱…' : '生成知识图谱'}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <Alert variant='destructive' className='mt-4'>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </section>
    </div>
  )
}
