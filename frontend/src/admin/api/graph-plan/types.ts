/** 类型声明（graph-plan）—— 与请求函数分离；请求见 index.ts */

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
