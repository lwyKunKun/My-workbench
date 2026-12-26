import { Position, type NodeHandle } from '@xyflow/react'
import type { KnowledgeGraphDetail, KnowledgeNode } from '@/admin/pw-api/knowledge-graph'
import {
  BRANCH_HEIGHT,
  BRANCH_WIDTH,
  MAIN_HEIGHT,
  MAIN_WIDTH,
  TERMINAL_NODE_ID,
  TERMINAL_SIZE,
  edgeStyle,
  type GraphSide,
  type KnowledgeEdgeData,
  type KnowledgeFlowEdge,
  type KnowledgeFlowNode,
  type KnowledgeNodeData,
} from './layout'

const HANDLE_SIZE = 1

/**
 * 声明式节点尺寸与连接点:
 * 布局已精确知道每张卡片的宽高与连接点位置,直接提供给 React Flow,
 * 首帧即可得到 measured + handleBounds,连线与 fitView 不必等待 ResizeObserver。
 */
const MAIN_HANDLES: NodeHandle[] = [
  {
    id: 'top',
    type: 'target',
    position: Position.Top,
    x: MAIN_WIDTH / 2 - HANDLE_SIZE / 2,
    y: 0,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'bottom',
    type: 'source',
    position: Position.Bottom,
    x: MAIN_WIDTH / 2 - HANDLE_SIZE / 2,
    y: MAIN_HEIGHT - HANDLE_SIZE,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'source-left',
    type: 'source',
    position: Position.Left,
    x: 0,
    y: MAIN_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'source-right',
    type: 'source',
    position: Position.Right,
    x: MAIN_WIDTH - HANDLE_SIZE,
    y: MAIN_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
]

const BRANCH_HANDLES: NodeHandle[] = [
  {
    id: 'source-left',
    type: 'source',
    position: Position.Left,
    x: 0,
    y: BRANCH_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'target-left',
    type: 'target',
    position: Position.Left,
    x: 0,
    y: BRANCH_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'source-right',
    type: 'source',
    position: Position.Right,
    x: BRANCH_WIDTH - HANDLE_SIZE,
    y: BRANCH_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
  {
    id: 'target-right',
    type: 'target',
    position: Position.Right,
    x: BRANCH_WIDTH - HANDLE_SIZE,
    y: BRANCH_HEIGHT / 2 - HANDLE_SIZE / 2,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
]

const TERMINAL_HANDLES: NodeHandle[] = [
  {
    id: 'top',
    type: 'target',
    position: Position.Top,
    x: TERMINAL_SIZE / 2 - HANDLE_SIZE / 2,
    y: 0,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  },
]

export interface GraphViewModel {
  nodes: KnowledgeFlowNode[]
  edges: KnowledgeFlowEdge[]
  /** 所有含分支子节点的节点 id(供「全部收起」使用) */
  foldableIds: string[]
  /** 主轴阶段数 */
  stageCount: number
}

function compareDomainNodes(a: KnowledgeNode, b: KnowledgeNode): number {
  const sa = a.sortOrder ?? Number.MAX_SAFE_INTEGER
  const sb = b.sortOrder ?? Number.MAX_SAFE_INTEGER
  if (sa !== sb) return sa - sb
  return a.id - b.id
}

/**
 * 折叠只沿分支父子边隐藏后代,主轴阶段链永不被折叠隐藏。
 * 入参 edges 应是完整的(未过滤隐藏节点的)分支连线集合。
 */
export function collectHiddenIds(
  edges: KnowledgeFlowEdge[],
  collapsedIds: Iterable<string>
): Set<string> {
  const childrenByParent = new Map<string, string[]>()
  for (const edge of edges) {
    if (edge.data?.kind !== 'branch') continue
    const siblings = childrenByParent.get(edge.source)
    if (siblings) siblings.push(edge.target)
    else childrenByParent.set(edge.source, [edge.target])
  }

  const hidden = new Set<string>()
  const queue: string[] = []
  for (const collapsedId of collapsedIds) {
    for (const child of childrenByParent.get(collapsedId) ?? []) {
      queue.push(child)
    }
  }
  while (queue.length > 0) {
    const current = queue.shift() as string
    if (hidden.has(current)) continue
    hidden.add(current)
    for (const child of childrenByParent.get(current) ?? []) {
      queue.push(child)
    }
  }
  return hidden
}

/**
 * 将后端返回的「图谱元信息 + 扁平节点列表」转换为 React Flow 的节点/边:
 * - 阶段按 sortOrder,id 排成主轴,最后阶段连向派生的「终」节点;
 * - 分支通过 parentId 连向父节点,侧别由所属阶段索引奇偶决定(不持久化);
 * - 折叠状态只过滤分支后代与分支连线,主轴连线始终可见;
 * - 主轴连线在起点阶段 highlighted=true 时高亮为翠绿色。
 */
export function buildGraphModel(
  detail: KnowledgeGraphDetail,
  collapsedIds: ReadonlySet<string>,
  onToggleCollapse?: (nodeId: string) => void
): GraphViewModel {
  const byId = new Map<number, KnowledgeNode>(
    detail.nodes.map((node) => [node.id, node])
  )
  const mains = detail.nodes
    .filter((node) => node.nodeType === 'MAIN' && node.parentId == null)
    .sort(compareDomainNodes)
  const stageIndexByMain = new Map<number, number>(
    mains.map((node, index) => [node.id, index])
  )

  // 解析每个分支所属的主轴阶段(沿 parentId 上溯;防异常环)
  const stageCache = new Map<number, number | null>()
  const resolving = new Set<number>()
  const resolveStageIndex = (node: KnowledgeNode): number | null => {
    if (stageCache.has(node.id)) return stageCache.get(node.id) ?? null
    if (node.nodeType === 'MAIN') {
      const index = stageIndexByMain.get(node.id) ?? null
      stageCache.set(node.id, index)
      return index
    }
    if (node.parentId == null || resolving.has(node.id)) {
      stageCache.set(node.id, null)
      return null
    }
    resolving.add(node.id)
    const parent = byId.get(node.parentId)
    const index = parent ? resolveStageIndex(parent) : null
    resolving.delete(node.id)
    stageCache.set(node.id, index)
    return index
  }

  const branchChildrenByParent = new Map<number, KnowledgeNode[]>()
  const stageIndexByBranch = new Map<number, number>()
  for (const node of detail.nodes) {
    if (node.nodeType !== 'BRANCH' || node.parentId == null) continue
    if (!byId.has(node.parentId)) continue
    const stageIndex = resolveStageIndex(node)
    if (stageIndex == null) continue
    stageIndexByBranch.set(node.id, stageIndex)
    const siblings = branchChildrenByParent.get(node.parentId)
    if (siblings) siblings.push(node)
    else branchChildrenByParent.set(node.parentId, [node])
  }
  for (const siblings of branchChildrenByParent.values()) {
    siblings.sort(compareDomainNodes)
  }

  // 完整分支连线(含当前被折叠隐藏的部分),供后代收集与折叠计算
  const allBranchEdges: KnowledgeFlowEdge[] = []
  for (const node of detail.nodes) {
    const stageIndex = stageIndexByBranch.get(node.id)
    if (stageIndex == null || node.parentId == null) continue
    const parent = byId.get(node.parentId)
    if (!parent) continue
    const side: GraphSide = stageIndex % 2 === 0 ? 'left' : 'right'
    const data: KnowledgeEdgeData = { kind: 'branch', highlighted: false }
    allBranchEdges.push({
      id: `branch-${parent.id}-${node.id}`,
      source: String(parent.id),
      target: String(node.id),
      sourceHandle: side === 'left' ? 'source-left' : 'source-right',
      targetHandle: side === 'left' ? 'target-right' : 'target-left',
      type: 'straight',
      data,
      style: edgeStyle(false),
    })
  }

  const hiddenIds = collectHiddenIds(allBranchEdges, collapsedIds)
  const visibleIds = new Set<string>()
  for (const main of mains) visibleIds.add(String(main.id))
  for (const branchId of stageIndexByBranch.keys()) {
    const id = String(branchId)
    if (!hiddenIds.has(id)) visibleIds.add(id)
  }

  const descendantCountCache = new Map<number, number>()
  const countDescendants = (
    nodeId: number,
    stack = new Set<number>()
  ): number => {
    const cached = descendantCountCache.get(nodeId)
    if (cached != null) return cached
    if (stack.has(nodeId)) return 0
    stack.add(nodeId)
    let total = 0
    for (const child of branchChildrenByParent.get(nodeId) ?? []) {
      total += 1 + countDescendants(child.id, stack)
    }
    stack.delete(nodeId)
    descendantCountCache.set(nodeId, total)
    return total
  }

  const foldableIds: string[] = []
  for (const main of mains) {
    if ((branchChildrenByParent.get(main.id)?.length ?? 0) > 0) {
      foldableIds.push(String(main.id))
    }
  }
  for (const branchId of stageIndexByBranch.keys()) {
    if ((branchChildrenByParent.get(branchId)?.length ?? 0) > 0) {
      foldableIds.push(String(branchId))
    }
  }

  const makeNode = (
    node: KnowledgeNode,
    kind: 'main' | 'branch'
  ): KnowledgeFlowNode => {
    const id = String(node.id)
    const hasChildren = (branchChildrenByParent.get(node.id)?.length ?? 0) > 0
    const collapsed = hasChildren && collapsedIds.has(id)
    const data: KnowledgeNodeData = {
      kind,
      nodeId: id,
      node,
      sortOrder: node.sortOrder ?? 0,
      title: node.title,
      summary: node.summary,
      badgeText: node.badgeText,
      category: node.category,
      highlighted: node.highlighted,
      hasChildren,
      collapsed,
      hiddenCount: hasChildren ? countDescendants(node.id) : 0,
      side: null,
      stageIndex: null,
      onToggleCollapse,
    }
    const width = kind === 'main' ? MAIN_WIDTH : BRANCH_WIDTH
    const height = kind === 'main' ? MAIN_HEIGHT : BRANCH_HEIGHT
    return {
      id,
      type: 'knowledge',
      position: { x: 0, y: 0 },
      width,
      height,
      measured: { width, height },
      handles: kind === 'main' ? MAIN_HANDLES : BRANCH_HANDLES,
      draggable: false,
      data,
    }
  }

  const flowNodes: KnowledgeFlowNode[] = []
  for (const main of mains) {
    flowNodes.push(makeNode(main, 'main'))
  }
  for (const node of detail.nodes) {
    if (node.nodeType !== 'BRANCH') continue
    if (!stageIndexByBranch.has(node.id)) continue
    if (hiddenIds.has(String(node.id))) continue
    flowNodes.push(makeNode(node, 'branch'))
  }

  const hasTerminal = mains.length > 0
  if (hasTerminal) {
    flowNodes.push({
      id: TERMINAL_NODE_ID,
      type: 'terminal',
      position: { x: 0, y: 0 },
      width: TERMINAL_SIZE,
      height: TERMINAL_SIZE,
      measured: { width: TERMINAL_SIZE, height: TERMINAL_SIZE },
      handles: TERMINAL_HANDLES,
      draggable: false,
      selectable: false,
      data: {
        kind: 'terminal',
        nodeId: TERMINAL_NODE_ID,
        node: null,
        sortOrder: 0,
        title: '终',
        summary: '',
        badgeText: '',
        category: '',
        highlighted: false,
        hasChildren: false,
        collapsed: false,
        hiddenCount: 0,
        side: null,
        stageIndex: null,
      },
    })
  }

  const flowEdges: KnowledgeFlowEdge[] = []
  for (let index = 0; index < mains.length; index++) {
    const source = mains[index]
    const next = mains[index + 1]
    const targetId = next ? String(next.id) : TERMINAL_NODE_ID
    const highlighted = Boolean(source.highlighted)
    flowEdges.push({
      id: `spine-${source.id}-${targetId}`,
      source: String(source.id),
      target: targetId,
      sourceHandle: 'bottom',
      targetHandle: 'top',
      type: 'straight',
      data: { kind: 'spine', highlighted },
      style: edgeStyle(highlighted),
    })
  }
  for (const edge of allBranchEdges) {
    if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) continue
    flowEdges.push(edge)
  }

  return {
    nodes: flowNodes,
    edges: flowEdges,
    foldableIds,
    stageCount: mains.length,
  }
}
