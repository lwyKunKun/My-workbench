/** 类型声明（flash）—— 与请求函数分离；请求见 index.ts */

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
