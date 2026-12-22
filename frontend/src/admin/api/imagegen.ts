import { adminRequest } from './client';
import { requestTable } from './system';

export type ImageTask = {
  id?: number;
  batchNo?: string;
  modelId?: number;
  providerCode?: string;
  modelKey?: string;
  prompt: string;
  size?: string;
  status?: string; // pending processing completed failed
  ossId?: number;
  ossUrl?: string;
  remoteUrl?: string;
  errorMsg?: string;
  elapsedMs?: number;
  createTime?: string;
};

export type ImageModelOption = {
  id: number;
  displayName: string;
  providerCode: string;
  modelKey: string;
  /** spec JSON 文本（defaultSize 等） */
  spec?: string;
};

export function imageOptions() {
  return adminRequest<ImageModelOption[]>('/image/options');
}

export function generateImage(body: {
  modelId: number;
  prompt: string;
  size?: string;
  count?: number;
}) {
  return adminRequest<ImageTask[]>('/image/task/generate', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function listImageTask(params?: {
  status?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<ImageTask>('/image/task/list', params);
}

export function deleteImageTask(ids: number[]) {
  return adminRequest<void>(`/image/task/${ids.join(',')}`, { method: 'DELETE' });
}
