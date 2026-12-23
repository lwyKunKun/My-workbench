/** 类型声明（ai）—— 与请求函数分离；请求见 index.ts */

export type AiProvider = {
  id?: number;
  code: string;
  displayName: string;
  protocol: string;
  baseUrl?: string;
  credentialKey?: string;
  status?: string;
  sortOrder?: number;
  remark?: string;
  createBy?: string;
};

export type AiModel = {
  id?: number;
  modelType: string; // chat image rerank
  providerCode: string;
  modelKey: string;
  displayName: string;
  spec?: string;
  status?: string;
  sortOrder?: number;
  remark?: string;
  createBy?: string;
};

export type AiFeatureVo = {
  code: string;
  label: string;
  description: string;
  modelType: string;
  allowOverride: boolean;
  bound: boolean;
  modelId?: number | null;
  modelName?: string | null;
  disableThinking?: string;
};

export type AiSkill = {
  id?: number;
  name: string;
  description?: string;
  content: string;
  enabled?: boolean;
  sortOrder?: number;
  remark?: string;
  createBy?: string;
};

export type AiMeta = {
  protocols: string[];
  modelTypes: { code: string; label: string }[];
  features: AiFeatureVo[];
};
