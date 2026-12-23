import { adminRequest } from './client';

export type ClarifyQuestion = {
  key: string;
  question: string;
  options?: string[];
};

export type GraphPlanAnswer = {
  questionKey: string;
  selectedOptions?: string[];
  customText?: string;
};

export type GraphPlanRound = {
  round: number;
  reply?: string;
  questions: ClarifyQuestion[];
  answers: GraphPlanAnswer[];
};

export type GraphPlanDraft = {
  title: string;
  description?: string;
  assumptions?: string[];
  spines: unknown[];
};

export type GraphPlanSession = {
  id: number;
  title: string;
  goal: string;
  status: 'NEED_INFO' | 'READY' | 'GENERATED';
  clarifyRound: number;
  maxRounds: number;
  rounds: GraphPlanRound[];
  plan?: GraphPlanDraft | null;
  graphId?: number | null;
  createTime?: string;
  updateTime?: string;
};

export type GraphPlanSummary = {
  id: number;
  title: string;
  goal: string;
  status: string;
  graphId?: number | null;
  updateTime?: string;
};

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
