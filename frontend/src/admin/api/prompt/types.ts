/** 类型声明（prompt）—— 与请求函数分离；请求见 index.ts */

export type PromptCategory = {
  id?: number;
  name: string;
  icon?: string;
  description?: string;
  sort?: number;
  status?: string;
  remark?: string;
  createBy?: string;
  createTime?: string;
};

export type PromptImage = {
  id?: number;
  promptId?: number;
  ossId?: number;
  imageUrl: string;
  imageName?: string;
  sort?: number;
};

export type PromptLink = {
  id?: number;
  promptId?: number;
  title: string;
  url: string;
  description?: string;
  sort?: number;
};

export type PromptInfo = {
  id?: number;
  title: string;
  description?: string;
  content: string;
  negativeContent?: string;
  categoryId?: number;
  /** 列表回填的分类名（非表字段） */
  categoryName?: string;
  promptType?: string; // text image video code
  source?: string; // original collected
  isPublic?: string; // 0私有 1公开
  status?: string;
  sort?: number;
  usageCount?: number;
  remark?: string;
  createBy?: string;
  createTime?: string;
  /** 编辑回显/提交的关联数据（非表字段） */
  images?: PromptImage[];
  links?: PromptLink[];
};
