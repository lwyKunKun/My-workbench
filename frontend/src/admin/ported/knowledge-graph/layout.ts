import type { Edge, Node, XYPosition } from '@xyflow/react'
import type { KnowledgeNode } from '@/admin/pw-api/knowledge-graph'

// ---------------------------------------------------------------------------
// 尺寸/间距常量:自定义节点组件与布局函数共用,避免视觉尺寸与算法脱节
// ---------------------------------------------------------------------------

export const MAIN_WIDTH = 320
export const MAIN_HEIGHT = 148
export const BRANCH_WIDTH = 288
export const BRANCH_HEIGHT = 132
export const TERMINAL_SIZE = 48

/** 主轴阶段中心默认纵距(px) */
export const MAIN_STEP_Y = 240
/** 相邻阶段垂直带之间的最小安全间距 */
export const STAGE_SAFE_GAP = 32
/** 主轴卡边缘到第一列分支、以及分支列之间的水平间距 */
export const BRANCH_COLUMN_GAP = 72
/** 分支子树之间/兄弟节点之间的垂直间距 */
export const BRANCH_ROW_GAP = 24
/** 最后一个阶段垂直带底部到终点顶部的间距 */
export const TERMINAL_GAP = 56

export const EDGE_COLOR = '#d4d4d8'
export const EDGE_COLOR_HIGHLIGHTED = '#10b981'

/** 前端派生的「终」节点 id(不落库) */
export const TERMINAL_NODE_ID = '__terminal__'

// ---------------------------------------------------------------------------
// React Flow 视图类型
// ---------------------------------------------------------------------------

export type GraphSide = 'left' | 'right'

export type KnowledgeFlowKind = 'main' | 'branch' | 'terminal'

export type KnowledgeNodeData = {
  kind: KnowledgeFlowKind
  /** 对应数据库节点 id(终节点为 '__terminal__') */
  nodeId: string
  node: KnowledgeNode | null
  sortOrder: number
  title: string
  summary: string
  badgeText: string
  category: string
  highlighted: boolean
  /** 是否含分支子节点(主轴后续阶段不算折叠子节点) */
  hasChildren: boolean
  collapsed: boolean
  /** 折叠时被隐藏的全部后代数量 */
  hiddenCount: number
  /** 布局后写入:分支所在侧(主轴阶段也可写入其分支侧) */
  side: GraphSide | null
  /** 布局后写入:所属主轴阶段索引 */
  stageIndex: number | null
  onToggleCollapse?: (nodeId: string) => void
}

export type KnowledgeFlowNode = Node<
  KnowledgeNodeData,
  'knowledge' | 'terminal'
>

export type KnowledgeEdgeData = {
  kind: 'spine' | 'branch'
  highlighted: boolean
}

export type KnowledgeFlowEdge = Edge<KnowledgeEdgeData, 'straight'>

export interface GraphLayoutResult {
  nodes: KnowledgeFlowNode[]
  edges: KnowledgeFlowEdge[]
}

// ---------------------------------------------------------------------------
// 布局算法(纯函数)
// ---------------------------------------------------------------------------

function compareOrder(a: KnowledgeFlowNode, b: KnowledgeFlowNode): number {
  const sa =
    a.data.sortOrder == null ? Number.MAX_SAFE_INTEGER : a.data.sortOrder
  const sb =
    b.data.sortOrder == null ? Number.MAX_SAFE_INTEGER : b.data.sortOrder
  if (sa !== sb) return sa - sb
  return (a.data.node?.id ?? 0) - (b.data.node?.id ?? 0)
}

/**
 * 主轴树状图自动布局(纯函数,不修改入参、不依赖 DOM/随机数):
 *
 * 1. 主轴阶段中心 x=0,按 sortOrder,id 排序;默认中心纵距 240px。
 * 2. 第 1 个阶段(index 0)分支向左,第 2 个向右,依次交替;分支后代继承阶段侧别,
 *    并按「卡片宽度 + 列间距」向同侧外延。
 * 3. 每棵分支子树先自底向上测量高度,再按列放置、父节点垂直居中于子节点;
 *    同一阶段的多个分支根作为一组垂直堆叠,组高 H。
 * 4. 阶段垂直带半高 R = max(主轴卡高/2, H/2)。首阶段 y0=0,后续:
 *      yi = max(y(i-1) + MAIN_STEP_Y, y(i-1) + R(i-1) + STAGE_SAFE_GAP + R)
 *    从而保证任意相邻阶段(即使一左一右)的分支组自上而下保持安全间距,
 *    前一组底部不会越过下一组的顶部。
 * 5. 终点位于最后一个阶段垂直带底部之下,水平居中。
 */
export function calculateGraphLayout(
  nodes: KnowledgeFlowNode[],
  edges: KnowledgeFlowEdge[]
): GraphLayoutResult {
  const nodeById = new Map(nodes.map((node) => [node.id, node]))

  // 分支父子关系只取 branch 边;主轴边不参与折叠/分支测高
  const branchChildren = new Map<string, KnowledgeFlowNode[]>()
  for (const edge of edges) {
    if (edge.data?.kind !== 'branch') continue
    const child = nodeById.get(edge.target)
    if (!child) continue
    const siblings = branchChildren.get(edge.source)
    if (siblings) siblings.push(child)
    else branchChildren.set(edge.source, [child])
  }
  for (const siblings of branchChildren.values()) {
    siblings.sort(compareOrder)
  }

  const mainNodes = nodes
    .filter((node) => node.data.kind === 'main')
    .sort(compareOrder)
  const terminalNode =
    nodes.find((node) => node.data.kind === 'terminal') ?? null

  const measureCache = new Map<string, number>()
  const visiting = new Set<string>()

  const measure = (nodeId: string): number => {
    const cached = measureCache.get(nodeId)
    if (cached != null) return cached
    if (visiting.has(nodeId)) return BRANCH_HEIGHT
    visiting.add(nodeId)
    const children = branchChildren.get(nodeId) ?? []
    let height = BRANCH_HEIGHT
    if (children.length > 0) {
      const childrenHeight = children.reduce(
        (sum, child, index) =>
          sum + measure(child.id) + (index > 0 ? BRANCH_ROW_GAP : 0),
        0
      )
      height = Math.max(BRANCH_HEIGHT, childrenHeight)
    }
    visiting.delete(nodeId)
    measureCache.set(nodeId, height)
    return height
  }

  interface StageLayout {
    main: KnowledgeFlowNode
    index: number
    side: GraphSide
    /** 分支节点相对分支组顶部的左上角坐标 */
    relative: Map<string, XYPosition>
    groupHeight: number
    radius: number
    y: number
  }

  const computeRelative = (
    stageMain: KnowledgeFlowNode,
    index: number
  ): { relative: Map<string, XYPosition>; groupHeight: number } => {
    const side: GraphSide = index % 2 === 0 ? 'left' : 'right'
    const roots = branchChildren.get(stageMain.id) ?? []
    const relative = new Map<string, XYPosition>()

    const place = (
      node: KnowledgeFlowNode,
      top: number,
      depth: number
    ): void => {
      const children = branchChildren.get(node.id) ?? []
      const subtreeHeight = measure(node.id)
      let nodeTop: number
      if (children.length > 0) {
        const childrenHeight = children.reduce(
          (sum, child, i) =>
            sum + measure(child.id) + (i > 0 ? BRANCH_ROW_GAP : 0),
          0
        )
        let cursor = top + (subtreeHeight - childrenHeight) / 2
        const childrenCenter = cursor + childrenHeight / 2
        for (const child of children) {
          place(child, cursor, depth + 1)
          cursor += measure(child.id) + BRANCH_ROW_GAP
        }
        nodeTop = childrenCenter - BRANCH_HEIGHT / 2
      } else {
        nodeTop = top + (subtreeHeight - BRANCH_HEIGHT) / 2
      }
      const x =
        side === 'left'
          ? -(MAIN_WIDTH / 2 + BRANCH_COLUMN_GAP + BRANCH_WIDTH) -
            depth * (BRANCH_WIDTH + BRANCH_COLUMN_GAP)
          : MAIN_WIDTH / 2 +
            BRANCH_COLUMN_GAP +
            depth * (BRANCH_WIDTH + BRANCH_COLUMN_GAP)
      relative.set(node.id, { x, y: nodeTop })
    }

    let cursor = 0
    for (const root of roots) {
      place(root, cursor, 0)
      cursor += measure(root.id) + BRANCH_ROW_GAP
    }
    const groupHeight = roots.length > 0 ? cursor - BRANCH_ROW_GAP : 0
    return { relative, groupHeight }
  }

  // 先按阶段算出分支组高度,再按阶段带顺序约束确定每个阶段中心 y
  const stages: StageLayout[] = []
  for (let index = 0; index < mainNodes.length; index++) {
    const main = mainNodes[index]
    const side: GraphSide = index % 2 === 0 ? 'left' : 'right'
    const { relative, groupHeight } = computeRelative(main, index)
    const radius = Math.max(MAIN_HEIGHT / 2, groupHeight / 2)
    let y = 0
    if (index > 0) {
      const prev = stages[index - 1]
      y = Math.max(
        prev.y + MAIN_STEP_Y,
        prev.y + prev.radius + STAGE_SAFE_GAP + radius
      )
    }
    stages.push({
      main,
      index,
      side,
      relative,
      groupHeight,
      radius,
      y,
    })
  }

  const placements = new Map<
    string,
    { position: XYPosition; side: GraphSide | null; stageIndex: number }
  >()

  for (const stage of stages) {
    placements.set(stage.main.id, {
      position: {
        x: -MAIN_WIDTH / 2,
        y: stage.y - MAIN_HEIGHT / 2,
      },
      side: stage.side,
      stageIndex: stage.index,
    })
    const groupTop = stage.y - stage.groupHeight / 2
    for (const [nodeId, relative] of stage.relative) {
      placements.set(nodeId, {
        position: { x: relative.x, y: groupTop + relative.y },
        side: stage.side,
        stageIndex: stage.index,
      })
    }
  }

  if (terminalNode && stages.length > 0) {
    const last = stages[stages.length - 1]
    const lastBandBottom = last.y + last.radius
    placements.set(terminalNode.id, {
      position: {
        x: -TERMINAL_SIZE / 2,
        y: lastBandBottom + TERMINAL_GAP,
      },
      side: null,
      stageIndex: stages.length,
    })
  }

  const positionedNodes: KnowledgeFlowNode[] = nodes.map((node) => {
    const placement = placements.get(node.id)
    if (!placement) return node
    return {
      ...node,
      position: placement.position,
      data: {
        ...node.data,
        side: placement.side,
        stageIndex: placement.stageIndex,
      },
    }
  })

  return {
    nodes: positionedNodes,
    edges: edges.map((edge) => ({ ...edge })),
  }
}

/** 生成连线样式(主轴高亮/默认浅灰) */
export function edgeStyle(highlighted: boolean) {
  return {
    stroke: highlighted ? EDGE_COLOR_HIGHLIGHTED : EDGE_COLOR,
    strokeWidth: highlighted ? 2 : 1.5,
    pointerEvents: 'none' as const,
  }
}
