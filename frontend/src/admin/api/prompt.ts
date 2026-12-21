import { adminRequest } from './client';
import { requestTable } from './system';

/** 提示词分类（扁平结构，不分页） */
export type PromptCategory = {
  id?: number;
  name: string;
  icon?: string;
  description?: string;
  sort?: number;
  status?: string;
  remark?: string;
  createBy?: string;
  createTime?: string;
};

/** 提示词图片（ossId 对应 sys_oss） */
export type PromptImage = {
  id?: number;
  promptId?: number;
  ossId?: number;
  imageUrl: string;
  imageName?: string;
  sort?: number;
};

/** 提示词关联链接 */
export type PromptLink = {
  id?: number;
  promptId?: number;
  title: string;
  url: string;
  description?: string;
  sort?: number;
};

export type PromptInfo = {
  id?: number;
  title: string;
  description?: string;
  content: string;
  negativeContent?: string;
  categoryId?: number;
  /** 列表回填的分类名（非表字段） */
  categoryName?: string;
  promptType?: string; // text image video code
  source?: string; // original collected
  isPublic?: string; // 0私有 1公开
  status?: string;
  sort?: number;
  usageCount?: number;
  remark?: string;
  createBy?: string;
  createTime?: string;
  /** 编辑回显/提交的关联数据（非表字段） */
  images?: PromptImage[];
  links?: PromptLink[];
};

// ---------- 提示词分类 ----------

export function listPromptCategory(params?: { name?: string; status?: string }) {
  const q = new URLSearchParams();
  if (params) Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, String(v)); });
  const qs = q.toString();
  return adminRequest<PromptCategory[]>('/prompt/category/list' + (qs ? `?${qs}` : ''));
}

export function addPromptCategory(data: PromptCategory) {
  return adminRequest<void>('/prompt/category', { method: 'POST', body: JSON.stringify(data) });
}

export function updatePromptCategory(data: PromptCategory) {
  return adminRequest<void>('/prompt/category', { method: 'PUT', body: JSON.stringify(data) });
}

export function deletePromptCategory(ids: number[]) {
  return adminRequest<void>(`/prompt/category/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 提示词 ----------

export function listPrompt(params: {
  title?: string;
  categoryId?: number;
  promptType?: string;
  status?: string;
  isPublic?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<PromptInfo>('/prompt/info/list', params);
}

/** 详情含 images/links，供编辑回显 */
export function getPrompt(id: number) {
  return adminRequest<PromptInfo>(`/prompt/info/${id}`);
}

export function addPrompt(data: PromptInfo) {
  return adminRequest<void>('/prompt/info', { method: 'POST', body: JSON.stringify(data) });
}

export function updatePrompt(data: PromptInfo) {
  return adminRequest<void>('/prompt/info', { method: 'PUT', body: JSON.stringify(data) });
}

export function deletePrompt(ids: number[]) {
  return adminRequest<void>(`/prompt/info/${ids.join(',')}`, { method: 'DELETE' });
}

/** 类型/来源文案（对齐 personal-work format） */
export const promptTypeText: Record<string, string> = {
  text: '文本',
  image: '图像',
  video: '视频',
  code: '代码',
};

export const promptSourceText: Record<string, string> = {
  original: '原创',
  collected: '收集',
};
