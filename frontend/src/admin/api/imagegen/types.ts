/** 类型声明（imagegen）—— 与请求函数分离；请求见 index.ts */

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
