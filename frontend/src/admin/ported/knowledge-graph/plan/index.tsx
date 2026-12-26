import { useNavigate } from '@/admin/compat/router'
import { Check, ChevronDown, History, Plus } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
import { PageShell } from '@/admin/components/layout/page-shell'
import { PlanConversation } from './components/plan-conversation'
import { PlanIntro } from './components/plan-intro'
import { PlanPreview } from './components/plan-preview'
import { PlanErrorState, PlanLoadingState } from './components/plan-states'
import {
  useAnswerGraphPlan,
  useCreateGraphPlan,
  useGenerateGraph,
  useGraphPlanSession,
  useGraphPlanSessions,
} from './hooks'
import { formatPlanTime, pendingRound, PLAN_STATUS_LABEL } from './lib'

function errorMessage(error: unknown): string | null {
  if (!error) return null
  return error instanceof Error ? error.message : '操作失败，请稍后重试'
}

/**
 * 图谱规划页:输入需求 → 多轮澄清 → 计划预览 → 一键生成知识图谱 → 打开画布。
 * 当前会话 id 放在 URL search 中,刷新或复制链接可恢复。
 */
export function GraphPlanPage({ sessionId }: { sessionId?: number }) {
  const navigate = useNavigate()
  const hasSession = typeof sessionId === 'number' && sessionId > 0

  const sessionQuery = useGraphPlanSession(sessionId)
  const sessionsQuery = useGraphPlanSessions()
  const createMutation = useCreateGraphPlan()
  const answerMutation = useAnswerGraphPlan()
  const generateMutation = useGenerateGraph()

  const recentSessions = sessionsQuery.data ?? []

  const resetMutations = () => {
    createMutation.reset()
    answerMutation.reset()
    generateMutation.reset()
  }

  const goToSession = (nextId?: number) => {
    void navigate({
      to: '/knowledge-graph/plan',
      search: nextId != null ? { sessionId: nextId } : {},
    })
    window.scrollTo({ top: 0 })
  }

  const startNew = () => {
    resetMutations()
    goToSession()
  }

  const handleCreate = (goal: string) => {
    createMutation.mutate(goal, {
      onSuccess: (session) => goToSession(session.id),
    })
  }

  const session = sessionQuery.data
  const pending = session ? pendingRound(session) : null

  const actions =
    hasSession || recentSessions.length > 0 ? (
      <div className='flex items-center gap-2'>
        {recentSessions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='gap-1.5'
              >
                <History className='size-3.5' />
                最近规划
                <ChevronDown className='size-3.5 opacity-60' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-80'>
              <DropdownMenuLabel className='text-xs text-muted-foreground'>
                最近规划
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {recentSessions.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => {
                    resetMutations()
                    goToSession(item.id)
                  }}
                  className='items-start gap-2 py-2'
                >
                  <div className='min-w-0 flex-1'>
                    <p className='truncate text-sm font-medium'>
                      {item.title || item.goal}
                    </p>
                    <p className='mt-0.5 truncate text-[11px] text-muted-foreground'>
                      {PLAN_STATUS_LABEL[item.status]} ·{' '}
                      {formatPlanTime(item.updateTime)}
                    </p>
                  </div>
                  {item.id === sessionId && (
                    <Check className='mt-0.5 size-3.5 shrink-0 text-muted-foreground' />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {hasSession && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='gap-1.5'
            onClick={startNew}
          >
            <Plus className='size-3.5' />
            新建规划
          </Button>
        )}
      </div>
    ) : undefined

  return (
    <PageShell
      title='图谱规划'
      description='通过几轮对话澄清需求，生成一张可继续编辑的主轴知识图谱'
      actions={actions}
      contentClassName='max-w-4xl'
    >
      {!hasSession ? (
        <PlanIntro
          loading={createMutation.isPending}
          error={errorMessage(createMutation.error)}
          onCreate={handleCreate}
        />
      ) : sessionQuery.isPending ? (
        <PlanLoadingState />
      ) : sessionQuery.isError ? (
        <PlanErrorState
          description={
            errorMessage(sessionQuery.error) ??
            '请稍后重试，或开始一个新的规划。'
          }
          onRetry={() => void sessionQuery.refetch()}
          onRestart={startNew}
        />
      ) : session ? (
        session.status === 'NEED_INFO' ? (
          pending ? (
            <PlanConversation
              key={`${session.id}-${pending.round}`}
              session={session}
              submitting={answerMutation.isPending}
              error={errorMessage(answerMutation.error)}
              onSubmit={(round, answers) => {
                if (!sessionId) return
                answerMutation.mutate({
                  sessionId,
                  payload: { round, answers },
                })
              }}
              onRestart={startNew}
            />
          ) : (
            <PlanErrorState
              title='会话数据不完整'
              description='没有找到待回答的问题，请重新开始规划。'
              onRestart={startNew}
            />
          )
        ) : session.plan ? (
          <PlanPreview
            session={session}
            generating={generateMutation.isPending}
            error={errorMessage(generateMutation.error)}
            onGenerate={() => {
              if (sessionId) generateMutation.mutate(sessionId)
            }}
            onRestart={startNew}
          />
        ) : (
          <PlanErrorState
            title='规划草案为空'
            description='当前会话还没有可用的计划草案，请重新开始规划。'
            onRestart={startNew}
          />
        )
      ) : (
        <PlanErrorState
          title='规划会话不存在'
          description='该会话可能已失效，请开始一个新的规划。'
          onRestart={startNew}
        />
      )}
    </PageShell>
  )
}
