/** 网页收藏分类目录 */
export interface BookmarkCategory {
  id: number
  name: string
  sort: number
}

/** 网页收藏条目 */
export interface Bookmark {
  id: number
  categoryId: number | null
  categoryName: string | null
  title: string
  translatedTitle: string
  url: string
  domain: string
  favicon: string
  description: string
  translatedDescription: string
  tags: string[]
  pinned: boolean
  openCount: number
  lastOpenTime: string | null
  createTime: string | null
  updateTime: string | null
}

/** 新增/编辑收藏提交参数 */
export interface BookmarkSaveParams {
  url: string
  title: string
  translatedTitle?: string
  categoryId: number | null
  newCategoryName?: string
  tags: string
  favicon?: string
  description: string
  translatedDescription?: string
  pinned: boolean
}

/** 自动抓取标题/描述/图标结果 */
export interface BookmarkPreviewResult {
  title: string
  description: string
  favicon: string
  fetchOk: boolean
  message: string
}

/** 浏览器书签 HTML 导入统计 */
export interface BookmarkImportResult {
  totalFound: number
  imported: number
  skipped: number
  skippedNonHttp: number
  foldersCreated: number
}

/** AI 自动整理建议（推荐分类/标签 + 外文中文译名；title 始终为原标题） */
export interface BookmarkAiSuggestResult {
  title: string
  translatedTitle: string
  categoryId: number | null
  categoryName: string
  isNewCategory: boolean
  tags: string[]
  description: string
  translatedDescription: string
  modelName: string
}

/** AI 批量整理单轮统计 */
export interface BookmarkBatchOrganizeResult {
  requested: number
  processed: number
  failed: number
  remainingBefore: number
  remaining: number
}
