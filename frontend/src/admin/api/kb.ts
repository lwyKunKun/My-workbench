import { adminRequest, getAdminToken } from './client';
import { requestTable } from './system';

export type KbSpace = {
  id?: number;
  name: string;
  description?: string;
  embeddingModel?: string;
  dimension?: number;
  chunkSize?: number;
  chunkOverlap?: number;
  topK?: number;
  status?: string;
  remark?: string;
  createTime?: string;
};

export type KbDocument = {
  id?: number;
  spaceId: number;
  ossId?: number;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  fileHash?: string;
  chunkCount?: number;
  status?: string;
  ingestStatus?: string; // pending processing completed failed
  errorMsg?: string;
  createTime?: string;
};

/** 引用条目（SSE citations 事件） */
export type KbCitation = {
  index: number;
  fileName: string;
  chunkNo: string;
  spaceId: string;
  snippet: string;
};

// ---------- 空间 ----------

export function listKbSpace() {
  return adminRequest<KbSpace[]>('/kb/space/list');
}

export function addKbSpace(data: Partial<KbSpace>) {
  return adminRequest<void>('/kb/space', { method: 'POST', body: JSON.stringify(data) });
}

export function updateKbSpace(data: Partial<KbSpace>) {
  return adminRequest<void>('/kb/space', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteKbSpace(ids: number[]) {
  return adminRequest<void>(`/kb/space/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 文档 ----------

export function listKbDocument(params: {
  spaceId: number;
  fileName?: string;
  ingestStatus?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<KbDocument>('/kb/document/list', params);
}

export async function uploadKbDocument(spaceId: number, file: File): Promise<KbDocument> {
  const headers = new Headers();
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`/kb/document/upload?spaceId=${spaceId}`, {
    method: 'POST',
    headers,
    body: form,
  });
  const body = await res.json();
  if (body.code !== 200) throw new Error(body.msg || '上传失败');
  return body.data;
}

export function uploadKbDocumentText(spaceId: number, fileName: string, content: string) {
  return adminRequest<KbDocument>('/kb/document/text', {
    method: 'POST',
    body: JSON.stringify({ spaceId, fileName, content }),
  });
}

export function deleteKbDocument(ids: number[]) {
  return adminRequest<void>(`/kb/document/${ids.join(',')}`, { method: 'DELETE' });
}

// ---------- 知识问答（SSE） ----------

export type KbChatHandlers = {
  onCitations?: (list: KbCitation[]) => void;
  onDelta?: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
};

/** fetch 流式读 SSE（原生 EventSource 带不了 Bearer 头） */
export async function kbChatStream(
  question: string,
  spaceIds: number[],
  handlers: KbChatHandlers,
  signal?: AbortSignal
) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch('/kb/chat', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({ question, spaceIds: spaceIds.length ? spaceIds : undefined }),
  });

  if (!res.ok || !res.body) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (j?.msg) msg = j.msg;
    } catch { /* ignore */ }
    handlers.onError?.(msg);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const handleEvent = (event: string, data: string) => {
    if (event === 'citations') {
      try {
        handlers.onCitations?.(JSON.parse(data) as KbCitation[]);
      } catch { /* ignore */ }
    } else if (event === 'delta') {
      handlers.onDelta?.(data);
    } else if (event === 'done') {
      handlers.onDone?.();
    } else if (event === 'error') {
      handlers.onError?.(data);
    }
  };

  // SSE 帧：event: xxx\ndata: xxx\n\n（data 可能多行）
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
      }
      if (dataLines.length > 0) handleEvent(event, dataLines.join('\n'));
    }
  }
  handlers.onDone?.();
}
