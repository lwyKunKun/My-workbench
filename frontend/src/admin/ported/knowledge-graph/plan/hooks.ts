import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  answerGraphPlanSession,
  createGraphPlanSession,
  generateGraphFromPlan,
  getGraphPlanSession,
  listGraphPlanSessions,
  type GraphPlanAnswerPayload,
  type GraphPlanSession,
} from '@/admin/pw-api/graph-plan'

export const graphPlanKeys = {
  all: ['graphPlan'] as const,
  sessions: () => [...graphPlanKeys.all, 'sessions'] as const,
  session: (id: number) => [...graphPlanKeys.all, 'session', id] as const,
}

export function useGraphPlanSessions() {
  return useQuery({
    queryKey: graphPlanKeys.sessions(),
    queryFn: listGraphPlanSessions,
    staleTime: 30_000,
  })
}

export function useGraphPlanSession(sessionId?: number) {
  return useQuery({
    queryKey: graphPlanKeys.session(sessionId ?? 0),
    queryFn: () => getGraphPlanSession(sessionId as number),
    enabled: typeof sessionId === 'number' && sessionId > 0,
  })
}

export function useCreateGraphPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (goal: string) => createGraphPlanSession(goal),
    onSuccess: (session) => {
      queryClient.setQueryData(graphPlanKeys.session(session.id), session)
      void queryClient.invalidateQueries({ queryKey: graphPlanKeys.sessions() })
    },
  })
}

export function useAnswerGraphPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      sessionId,
      payload,
    }: {
      sessionId: number
      payload: GraphPlanAnswerPayload
    }) => answerGraphPlanSession(sessionId, payload),
    onSuccess: (session) => {
      queryClient.setQueryData(graphPlanKeys.session(session.id), session)
      void queryClient.invalidateQueries({ queryKey: graphPlanKeys.sessions() })
    },
  })
}

export function useGenerateGraph() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: number) => generateGraphFromPlan(sessionId),
    onSuccess: (session: GraphPlanSession) => {
      queryClient.setQueryData(graphPlanKeys.session(session.id), session)
      void queryClient.invalidateQueries({ queryKey: graphPlanKeys.sessions() })
      void queryClient.invalidateQueries({ queryKey: ['knowledgeGraphs'] })
      toast.success('知识图谱已生成')
    },
  })
}
