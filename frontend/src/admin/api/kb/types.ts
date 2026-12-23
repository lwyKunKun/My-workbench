/** 类型声明（kb）—— 与请求函数分离；请求见 index.ts */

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

export type KbCitation = {
  index: number;
  fileName: string;
  chunkNo: string;
  spaceId: string;
  snippet: string;
};

export type KbChatHandlers = {
  onCitations?: (list: KbCitation[]) => void;
  onDelta?: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
};
