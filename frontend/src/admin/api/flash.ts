import { adminRequest } from './client';
import { requestTable } from './system';

/** 闪念/笔记（Blinko 风格共表） */
export type FlashNote = {
  id?: number;
  content: string;
  title?: string;
  noteType: string; // FLASH / NOTE
  tags?: string;
  pinned?: string;
  ragStatus?: string;
  source?: string;
  createBy?: string;
  createTime?: string;
  updateTime?: string;
};

export type TagStat = { tag: string; count: number };

export type NoteRefs = {
  outgoing: { noteId: number; title: string }[];
  incoming: { noteId: number; title: string }[];
};

export function listFlashNote(params?: {
  noteType?: string;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<FlashNote>('/flash/note/list', params);
}

export function addFlashNote(data: Partial<FlashNote>) {
  return adminRequest<FlashNote>('/flash/note', { method: 'POST', body: JSON.stringify(data) });
}

export function updateFlashNote(data: Partial<FlashNote>) {
  return adminRequest<FlashNote>('/flash/note', { method: 'PUT', body: JSON.stringify(data) });
}

export function pinFlashNote(id: number) {
  return adminRequest<void>(`/flash/note/${id}/pin`, { method: 'PUT' });
}

export function convertFlashNote(id: number) {
  return adminRequest<FlashNote>(`/flash/note/${id}/convert`, { method: 'PUT' });
}

export function deleteFlashNote(ids: number[]) {
  return adminRequest<void>(`/flash/note/${ids.join(',')}`, { method: 'DELETE' });
}

export function mergeFlashNotes(ids: number[]) {
  return adminRequest<FlashNote>('/flash/note/merge', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export function organizeFlashNote(id: number) {
  return adminRequest<FlashNote>(`/flash/note/${id}/organize`, { method: 'POST' });
}

export function flashTags() {
  return adminRequest<TagStat[]>('/flash/note/tags');
}

export function flashRefs(id: number) {
  return adminRequest<NoteRefs>(`/flash/note/refs?id=${id}`);
}
