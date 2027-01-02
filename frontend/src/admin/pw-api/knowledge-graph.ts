import { request } from '@/admin/pw-api/client'

// ---------- 类型 ----------

export type KnowledgeNodeType = 'MAIN' | 'BRANCH'

/** 节点内容模式:手写正文 / 关联已有笔记 */
export type KnowledgeNodeNoteMode = 'INLINE' | 'LINK'

/** 图谱摘要(列表卡片) */
export interface KnowledgeGraphSummary {
  id: number
  title: string
  description: string
  nodeCount: number
  /** 主轴阶段数 */
  mainCount: number
  createTime?: string
  updateTime?: string
}

/** 知识节点(MAIN 主轴阶段 / BRANCH 分支) */
export interface KnowledgeNode {
  id: number
  graphId: number
  parentId: number | null
  nodeType: KnowledgeNodeType
  /** 阶段胶囊徽章文案(仅 MAIN) */
  badgeText: string
  /** 分支分类标签(仅 BRANCH) */
  category: string
  title: string
  summary: string
  /** 完整 Markdown 正文 */
  content: string
  tags: string[]
  sortOrder: number
  /** 起点阶段高亮时其主轴连线为翠绿色 */
  highlighted: boolean
  /** 内容模式(历史节点缺省按 INLINE 处理) */
  noteMode?: KnowledgeNodeNoteMode
  /** 关联笔记 id(仅 LINK 模式有效) */
  linkedNoteId?: number | null
  /** 关联笔记是否仍存在 */
  linkedNoteExists?: boolean
  /** 关联笔记最新标题 */
  linkedNoteTitle?: string | null
  /** 弱关联个人 Wiki 相对路径（磁盘真源） */
  wikiPath?: string | null
  /** Wiki 根 code（空=默认根） */
  wikiRootCode?: string | null
  /** Wiki 路径对应文件是否仍存在 */
  wikiPathExists?: boolean
}

export interface KnowledgeGraphDetail {
  graph: KnowledgeGraphSummary
  nodes: KnowledgeNode[]
}

export interface KnowledgeGraphSavePayload {
  title: string
  description?: string
}

export interface KnowledgeNodeCreatePayload {
  nodeType: KnowledgeNodeType
  parentId?: number | null
  badgeText?: string
  category?: string
  title: string
  summary?: string
  content?: string
  tags?: string[]
  sortOrder?: number
  highlighted?: boolean
  noteMode?: KnowledgeNodeNoteMode
  linkedNoteId?: number | null
  /** 弱关联 Wiki 相对路径，空串清除 */
  wikiPath?: string | null
  wikiRootCode?: string | null
}

export type KnowledgeNodeUpdatePayload = Omit<
  KnowledgeNodeCreatePayload,
  'nodeType' | 'parentId'
>

// ---------- 字段归一化（后端 tags 为逗号分隔字符串、highlighted 为 '0'/'1'） ----------

type RawRecord = Record<string, unknown>

function normalizeNode(raw: RawRecord): KnowledgeNode {
  const rawTags = raw.tags
  const tags = Array.isArray(rawTags)
    ? (rawTags as string[])
    : typeof rawTags === 'string' && rawTags
      ? rawTags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
      : []
  return {
    ...(raw as unknown as KnowledgeNode),
    badgeText: (raw.badgeText as string) ?? '',
    category: (raw.category as string) ?? '',
    summary: (raw.summary as string) ?? '',
    content: (raw.content as string) ?? '',
    tags,
    highlighted: raw.highlighted === true || raw.highlighted === '1',
    noteMode: (raw.noteMode as KnowledgeNodeNoteMode) || 'INLINE',
  }
}

function toBackendNodeBody<T extends object>(data: T): Record<string, unknown> {
  const body: Record<string, unknown> = { ...(data as Record<string, unknown>) }
  if (Array.isArray(body.tags)) {
    body.tags = (body.tags as string[]).join(',')
  }
  if (typeof body.highlighted === 'boolean') {
    body.highlighted = body.highlighted ? '1' : '0'
  }
  return body
}

// ---------- 图谱 ----------

export function listKnowledgeGraphs() {
  return request<KnowledgeGraphSummary[]>({ url: '/graphs', method: 'get' })
}

/** 一次性拉取图谱元信息 + 预排序节点列表 */
export async function getKnowledgeGraph(graphId: number): Promise<KnowledgeGraphDetail> {
  const raw = await request<RawRecord>({
    url: `/graphs/${graphId}`,
    method: 'get',
  })
  const nodes = Array.isArray(raw?.nodes)
    ? (raw.nodes as RawRecord[]).map(normalizeNode)
    : []
  const graph = (raw?.graph as KnowledgeGraphSummary | undefined) ?? {
    id: raw.id as number,
    title: (raw.title as string) ?? '',
    description: (raw.description as string) ?? '',
    nodeCount: nodes.length,
    mainCount: nodes.filter((n) => n.nodeType === 'MAIN' && n.parentId == null).length,
    createTime: raw.createTime as string | undefined,
    updateTime: raw.updateTime as string | undefined,
  }
  return { graph, nodes }
}

export function addKnowledgeGraph(data: KnowledgeGraphSavePayload) {
  return request<KnowledgeGraphSummary>({
    url: '/graphs',
    method: 'post',
    data,
  })
}

export function updateKnowledgeGraph(
  graphId: number,
  data: KnowledgeGraphSavePayload
) {
  return request<KnowledgeGraphSummary>({
    url: `/graphs/${graphId}`,
    method: 'put',
    data,
  })
}

export function deleteKnowledgeGraph(graphId: number) {
  return request<void>({ url: `/graphs/${graphId}`, method: 'delete' })
}

// ---------- 节点 ----------

export function addKnowledgeNode(
  graphId: number,
  data: KnowledgeNodeCreatePayload
) {
  return request<RawRecord>({
    url: `/graphs/${graphId}/nodes`,
    method: 'post',
    data: toBackendNodeBody(data),
  }).then(normalizeNode)
}

export function updateKnowledgeNode(
  graphId: number,
  nodeId: number,
  data: KnowledgeNodeUpdatePayload
) {
  return request<RawRecord>({
    url: `/graphs/${graphId}/nodes/${nodeId}`,
    method: 'put',
    data: toBackendNodeBody(data),
  }).then(normalizeNode)
}

export function deleteKnowledgeNode(graphId: number, nodeId: number) {
  return request<void>({
    url: `/graphs/${graphId}/nodes/${nodeId}`,
    method: 'delete',
  })
}
