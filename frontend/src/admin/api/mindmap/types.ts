/** 类型声明（mindmap）—— 与请求函数分离；请求见 index.ts */

export type MindMap = {
  id?: number;
  title: string;
  summary?: string;
  tags?: string;
  mapData?: string;
  nodeCount?: number;
  syncRag?: string;
  sortOrder?: number;
  createBy?: string;
  createTime?: string;
  updateTime?: string;
};
