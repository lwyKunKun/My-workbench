import type {
  GraphPlanDraft,
  GraphPlanRound,
  GraphPlanSession,
  PlanBranch,
} from '@/admin/pw-api/graph-plan'

export const PLAN_STATUS_LABEL: Record<GraphPlanSession['status'], string> = {
  NEED_INFO: '待补充信息',
  READY: '计划已就绪',
  GENERATED: '已生成图谱',
}

/** 当前待回答轮次(最新且 answers 为 null) */
export function pendingRound(session: GraphPlanSession): GraphPlanRound | null {
  const last = session.rounds[session.rounds.length - 1]
  return last && last.answers == null ? last : null
}

/** 草案节点总数(主轴 + 全部层级分支) */
export function countPlanNodes(plan: GraphPlanDraft): number {
  const countBranches = (branches: PlanBranch[]): number =>
    branches.reduce(
      (sum, branch) => sum + 1 + countBranches(branch.children ?? []),
      0
    )
  return plan.spines.reduce(
    (sum, spine) => sum + 1 + countBranches(spine.branches ?? []),
    0
  )
}

export function formatPlanTime(value?: string): string {
  if (!value) return '刚刚'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatAnswerText(
  selectedOptions: string[],
  customText: string
): string {
  const parts = [...selectedOptions]
  if (customText.trim()) parts.push(customText.trim())
  return parts.join(' · ')
}
