import type { ImageTask, ImageModelOption } from './types';
import { adminRequest } from '../client';
import { requestTable } from '../system';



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

export * from './types';
