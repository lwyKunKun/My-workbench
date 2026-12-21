import { adminRequest } from './client';
import { requestTable } from './system';

/** AI 供应商（密钥只存 credential_key 引用路径，不存密钥值） */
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

/** AI 模型（spec 为按类型的能力参数 JSON 文本） */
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

/** AI 功能绑定项（featureVo） */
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

/** AI Skill */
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

// ---------- 供应商 ----------

export function listAiProvider(status?: string) {
  const qs = status ? `?status=${status}` : '';
  return adminRequest<AiProvider[]>(`/ai/provider/list${qs}`);
}

export function addAiProvider(data: AiProvider) {
  return adminRequest<void>('/ai/provider', { method: 'POST', body: JSON.stringify(data) });
}

export function updateAiProvider(data: AiProvider) {
  return adminRequest<void>('/ai/provider', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteAiProvider(id: number) {
  return adminRequest<void>(`/ai/provider/${id}`, { method: 'DELETE' });
}

// ---------- 模型库 ----------

export function listAiModel(params?: {
  modelType?: string;
  providerCode?: string;
  status?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<AiModel>('/ai/model/list', params);
}

export function aiModelOptions(modelType: string) {
  return adminRequest<{ id: number; displayName: string; providerCode: string; modelKey: string }[]>(
    `/ai/model/options?modelType=${modelType}`
  );
}

export function aiMeta() {
  return adminRequest<AiMeta>('/ai/model/meta');
}

export function addAiModel(data: AiModel) {
  return adminRequest<void>('/ai/model', { method: 'POST', body: JSON.stringify(data) });
}

export function updateAiModel(data: AiModel) {
  return adminRequest<void>('/ai/model', { method: 'PUT', body: JSON.stringify(data) });
}

export function changeAiModelStatus(id: number, status: '0' | '1') {
  return adminRequest<void>(`/ai/model/${id}/status?status=${status}`, { method: 'PUT' });
}

export function deleteAiModel(id: number) {
  return adminRequest<void>(`/ai/model/${id}`, { method: 'DELETE' });
}

// ---------- 功能绑定 ----------

export function listAiFeature() {
  return adminRequest<AiFeatureVo[]>('/ai/feature/list');
}

export function bindAiFeature(code: string, modelId: number) {
  return adminRequest<AiFeatureVo>(`/ai/feature/${code}?modelId=${modelId}`, { method: 'PUT' });
}

export function updateAiFeatureThinking(code: string, disableThinking: boolean) {
  return adminRequest<AiFeatureVo>(
    `/ai/feature/${code}/thinking?disableThinking=${disableThinking}`,
    { method: 'PUT' }
  );
}

// ---------- AI Skills ----------

export function listAiSkill(params?: { name?: string; pageNum?: number; pageSize?: number }) {
  return requestTable<AiSkill>('/ai/skill/list', params);
}

export function addAiSkill(data: AiSkill) {
  return adminRequest<void>('/ai/skill', { method: 'POST', body: JSON.stringify(data) });
}

export function updateAiSkill(data: AiSkill) {
  return adminRequest<void>('/ai/skill', { method: 'PUT', body: JSON.stringify(data) });
}

export function changeAiSkillEnabled(id: number, enabled: boolean) {
  return adminRequest<void>(`/ai/skill/${id}/enabled?enabled=${enabled}`, { method: 'PUT' });
}

export function deleteAiSkill(id: number) {
  return adminRequest<void>(`/ai/skill/${id}`, { method: 'DELETE' });
}
