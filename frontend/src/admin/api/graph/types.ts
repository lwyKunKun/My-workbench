/** 类型声明（graph）—— 与请求函数分离；请求见 index.ts */

export type KnowledgeGraph = {
  id?: number;
  title: string;
  description?: string;
  remark?: string;
  createTime?: string;
};

export type KnowledgeNode = {
  id?: number;
  graphId?: number;
  parentId?: number | null;
  nodeType: string; // MAIN / BRANCH
  badgeText?: string;
  category?: string;
  title: string;
  summary?: string;
  content?: string;
  tags?: string;
  sortOrder?: number;
  highlighted?: string;
};
