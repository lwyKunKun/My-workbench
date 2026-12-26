import { request } from '@/admin/pw-api/client'

// ---------- 类型 ----------

export type GraphPlanStatus = 'NEED_INFO' | 'READY' | 'GENERATED'

export interface ClarifyQuestion {
  key: string
  question: string
  options: string[]
  allowCustom?: boolean
}

export interface GraphPlanAnswer {
  questionKey: string
  selectedOptions: string[]
  customText: string
}

export interface GraphPlanRound {
  round: number
  reply: string
  questions: ClarifyQuestion[]
  /** 当前待回答轮次为 null */
  answers: GraphPlanAnswer[] | null
}

export interface PlanBranch {
  title: string
  category: string
  summary: string
  content: string
  tags: string[]
  children: PlanBranch[]
}

export interface PlanSpine {
  title: string
  badgeText: string
  summary: string
  content: string
  tags: string[]
  highlighted: boolean
  branches: PlanBranch[]
}

export interface GraphPlanDraft {
  title: string
  description: string
  assumptions: string[]
  spines: PlanSpine[]
}

export interface GraphPlanSession {
  id: number
  title: string
  goal: string
  status: GraphPlanStatus
  clarifyRound: number
  maxRounds: number
  rounds: GraphPlanRound[]
  plan: GraphPlanDraft | null
  graphId: number | null
  createTime?: string
  updateTime?: string
}

export interface GraphPlanSessionSummary {
  id: number
  title: string
  goal: string
  status: GraphPlanStatus
  graphId: number | null
  updateTime?: string
}

export interface GraphPlanAnswerPayload {
  round: number
  answers: {
    questionKey: string
    selectedOptions: string[]
    customText?: string
  }[]
}

// ---------- 接口 ----------

/** 创建规划会话并完成首轮评估(调用 LLM,超时放宽) */
export function createGraphPlanSession(goal: string) {
  return request<GraphPlanSession>({
    url: '/graph-plan/sessions',
    method: 'post',
    data: { goal },
    timeout: 300000,
  })
}

/** 当前用户最近规划会话 */
export function listGraphPlanSessions() {
  return request<GraphPlanSessionSummary[]>({
    url: '/graph-plan/sessions',
    method: 'get',
  })
}

export function getGraphPlanSession(sessionId: number) {
  return request<GraphPlanSession>({
    url: `/graph-plan/sessions/${sessionId}`,
    method: 'get',
  })
}

/** 提交一轮追问回答并推进(调用 LLM,超时放宽) */
export function answerGraphPlanSession(
  sessionId: number,
  payload: GraphPlanAnswerPayload
) {
  return request<GraphPlanSession>({
    url: `/graph-plan/sessions/${sessionId}/answers`,
    method: 'post',
    data: payload,
    timeout: 300000,
  })
}

/** 将 READY 草案写入知识图谱(幂等) */
export function generateGraphFromPlan(sessionId: number) {
  return request<GraphPlanSession>({
    url: `/graph-plan/sessions/${sessionId}/generate`,
    method: 'post',
  })
}
