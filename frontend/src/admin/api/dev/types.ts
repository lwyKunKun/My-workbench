/** 类型声明（dev）—— 与请求函数分离；请求见 index.ts */

export type DevTemplate = {
  id?: number;
  title: string;
  intro?: string;
  content: string;
  status?: string;
  sort?: number;
  remark?: string;
  createBy?: string;
  createTime?: string;
};

export type DevResource = {
  id?: number;
  name: string;
  /** 类型（字典 ai_tool） */
  resourceType: string;
  intro?: string;
  address: string;
  status?: string;
  sort?: number;
  remark?: string;
  createBy?: string;
  createTime?: string;
};
