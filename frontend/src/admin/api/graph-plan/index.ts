import type { GraphPlanAnswer, GraphPlanSession, GraphPlanSummary } from './types';
import { adminRequest } from '../client';







export function listPlanSessions() {
  return adminRequest<GraphPlanSummary[]>('/graph-plan/sessions');
}

export function getPlanSession(id: number) {
  return adminRequest<GraphPlanSession>(`/graph-plan/sessions/${id}`);
}

export function createPlanSession(goal: string) {
  return adminRequest<GraphPlanSession>('/graph-plan/sessions', {
    method: 'POST',
    body: JSON.stringify({ goal }),
  });
}

export function submitPlanAnswers(
  id: number,
  round: number,
  answers: GraphPlanAnswer[]
) {
  return adminRequest<GraphPlanSession>(`/graph-plan/sessions/${id}/answers`, {
    method: 'POST',
    body: JSON.stringify({ round, answers }),
  });
}

export function generatePlanGraph(id: number) {
  return adminRequest<GraphPlanSession>(`/graph-plan/sessions/${id}/generate`, {
    method: 'POST',
  });
}

export * from './types';
