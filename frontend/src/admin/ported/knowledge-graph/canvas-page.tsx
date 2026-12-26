import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@/admin/compat/router'
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  getViewportForBounds,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type NodeMouseHandler,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowLeft, Loader2, Network, Plus, RefreshCw } from 'lucide-react'
import {
  getKnowledgeGraph,
  type KnowledgeGraphDetail,
} from '@/admin/pw-api/knowledge-graph'
import { Button } from '@/admin/components/ui/button'
import { GraphToolbar } from './components/graph-toolbar'
import { KnowledgeCardNode } from './components/knowledge-card-node'
import {
  NodeDetailSheet,
  type NodeSheetRequest,
} from './components/node-detail-sheet'
import { TerminalNode } from './components/terminal-node'
import { buildGraphModel } from './graph-model'
import {
  calculateGraphLayout,
  type KnowledgeFlowEdge,
  type KnowledgeFlowNode,
} from './layout'
import './style.css'

const nodeTypes = {
  knowledge: KnowledgeCardNode,
  terminal: TerminalNode,
}

const MIN_ZOOM = 0.1
const MAX_ZOOM = 1.5
const FIT_MAX_ZOOM = 1
/** v13 的 padding 数值单位是 px(百分比需传 '10%' 字符串),24px 让最外侧卡片与终点不贴边 */
const FIT_PADDING = 24
const FIT_ANIMATION_MS = 300

/** 由布局节点(自带精确宽高)计算可见图边界,不依赖 React Flow 的异步测量队列 */
function getGraphBounds(nodes: KnowledgeFlowNode[]) {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const node of nodes) {
    const width = node.width ?? 0
    const height = node.height ?? 0
    if (width <= 0 || height <= 0) continue
    minX = Math.min(minX, node.position.x)
    minY = Math.min(minY, node.position.y)
    maxX = Math.max(maxX, node.position.x + width)
    maxY = Math.max(maxY, node.position.y + height)
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/**
 * 知识图谱画布页(全屏叠加层):
 * 首次加载/居中重置/全部展开收起触发居中适配;单节点折叠只重算布局并保留当前视角,
 * 节点位置由 CSS transform 过渡平滑移动。
 */
export function KnowledgeGraphCanvasPage({ graphId }: { graphId: number }) {
  const navigate = useNavigate()
  const validId = Number.isInteger(graphId) && graphId > 0
  const detailQuery = useQuery({
    queryKey: ['knowledgeGraph', graphId],
    queryFn: () => getKnowledgeGraph(graphId),
    enabled: validId,
  })
  const graph = detailQuery.data?.graph

  return (
    <div className='kg-canvas-shell fixed inset-0 z-50 flex h-svh flex-col bg-[#f8f9fa] text-zinc-900'>
      <header className='flex h-14 shrink-0 items-center gap-3 border-b border-zinc-200/80 bg-white px-4'>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-8 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
          onClick={() => void navigate({ to: '/knowledge-graph' })}
          aria-label='返回图谱列表'
        >
          <ArrowLeft className='size-4' />
        </Button>
        <div className='min-w-0 flex-1'>
          <h1 className='truncate text-sm leading-5 font-semibold tracking-tight'>
            {graph?.title ?? '知识图谱'}
          </h1>
          {graph?.description && (
            <p className='truncate text-xs leading-4 text-zinc-500'>
              {graph.description}
            </p>
          )}
        </div>
        {graph && (
          <div className='hidden shrink-0 items-center gap-2 text-xs text-zinc-500 sm:flex'>
            <span className='rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5'>
              {graph.mainCount} 个阶段
            </span>
            <span className='rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5'>
              {graph.nodeCount} 个节点
            </span>
          </div>
        )}
      </header>

      <div className='relative min-h-0 flex-1 overflow-hidden'>
        {!validId ? (
          <CanvasMessage
            title='图谱地址无效'
            description='请返回图谱列表重新选择一张图谱。'
            onBack={() => void navigate({ to: '/knowledge-graph' })}
          />
        ) : detailQuery.isPending ? (
          <div className='flex h-full items-center justify-center'>
            <Loader2 className='size-5 animate-spin text-zinc-400' />
          </div>
        ) : detailQuery.isError ? (
          <CanvasMessage
            title='图谱加载失败'
            description={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : '请稍后重试。'
            }
            onRetry={() => void detailQuery.refetch()}
            onBack={() => void navigate({ to: '/knowledge-graph' })}
          />
        ) : detailQuery.data ? (
          <ReactFlowProvider>
            <GraphCanvas detail={detailQuery.data} />
          </ReactFlowProvider>
        ) : null}
      </div>
    </div>
  )
}

function CanvasMessage({
  title,
  description,
  onRetry,
  onBack,
}: {
  title: string
  description: string
  onRetry?: () => void
  onBack: () => void
}) {
  return (
    <div className='flex h-full items-center justify-center p-6'>
      <div className='flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-8 py-9 text-center shadow-sm'>
        <div className='flex size-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500'>
          <Network className='size-5' />
        </div>
        <h2 className='text-base font-semibold'>{title}</h2>
        <p className='text-sm leading-6 text-zinc-500'>{description}</p>
        <div className='mt-1 flex items-center gap-2'>
          {onRetry && (
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='gap-1.5'
              onClick={onRetry}
            >
              <RefreshCw className='size-3.5' />
              重试
            </Button>
          )}
          <Button type='button' size='sm' onClick={onBack}>
            返回图谱列表
          </Button>
        </div>
      </div>
    </div>
  )
}

function GraphCanvas({ detail }: { detail: KnowledgeGraphDetail }) {
  const graphId = detail.graph.id
  const { setViewport } = useReactFlow<KnowledgeFlowNode, KnowledgeFlowEdge>()
  const nodesInitialized = useNodesInitialized()
  const canvasRef = useRef<HTMLDivElement>(null)
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())
  const [sheet, setSheet] = useState<NodeSheetRequest | null>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const pendingFitRef = useRef(false)
  const didInitialFitRef = useRef(false)

  const toggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return next
    })
  }, [])

  const model = useMemo(
    () => buildGraphModel(detail, collapsedIds, toggleCollapse),
    [detail, collapsedIds, toggleCollapse]
  )
  const layout = useMemo(
    () => calculateGraphLayout(model.nodes, model.edges),
    [model]
  )
  const { edges } = layout

  // 布局节点自带精确宽高/连接点(声明式 measured + handles),首帧即可渲染连线;
  // onNodesChange 继续接收选择/尺寸变更并写回 nodes,保持标准受控用法。
  const [flowNodes, setFlowNodes, onNodesChange] =
    useNodesState<KnowledgeFlowNode>(layout.nodes)
  useEffect(() => {
    setFlowNodes(layout.nodes)
  }, [layout.nodes, setFlowNodes])

  const hasCollapsed = model.foldableIds.some((id) => collapsedIds.has(id))

  /**
   * 居中适配:布局节点已带精确位置与宽高,直接算边界 -> getViewportForBounds -> setViewport。
   * 不依赖 React Flow v13 异步测量/排队机制;duration=0 为即时居中,duration>0 为平滑动画。
   */
  const fitGraph = useCallback(
    (duration: number) => {
      const container = canvasRef.current
      if (!container) return
      const bounds = getGraphBounds(layout.nodes)
      const width = container.clientWidth
      const height = container.clientHeight
      if (!bounds || width <= 0 || height <= 0) return
      const viewport = getViewportForBounds(
        bounds,
        width,
        height,
        MIN_ZOOM,
        FIT_MAX_ZOOM,
        FIT_PADDING
      )
      void setViewport(viewport, duration > 0 ? { duration } : undefined)
    },
    [layout.nodes, setViewport]
  )

  // 首次居中(含空图新增首个阶段)不等待节点测量;之后只在「全部展开/收起」或点击居中重置时动画居中。
  // 注意不要在 cleanup 中取消这次 fit(开发态 StrictMode 的 setup→cleanup→setup 会取消唯一一次居中)
  useEffect(() => {
    if (!nodesInitialized) return
    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true
      pendingFitRef.current = false
      fitGraph(0)
      return
    }
    if (pendingFitRef.current) {
      pendingFitRef.current = false
      fitGraph(FIT_ANIMATION_MS)
    }
  }, [nodesInitialized, flowNodes, fitGraph])

  const openSheet = (request: NodeSheetRequest) => {
    setSheetKey((value) => value + 1)
    setSheet(request)
  }

  const handleNodeClick: NodeMouseHandler<KnowledgeFlowNode> = useCallback(
    (_event, node) => {
      if (node.data.kind === 'terminal') return
      const nodeId = node.data.node?.id
      if (nodeId == null) return
      setSheetKey((value) => value + 1)
      setSheet({ mode: 'view', nodeId })
    },
    []
  )

  const handleFitView = () => {
    fitGraph(FIT_ANIMATION_MS)
  }

  const handleToggleAll = () => {
    const next = hasCollapsed
      ? new Set<string>()
      : new Set<string>(model.foldableIds)
    const unchanged =
      next.size === collapsedIds.size &&
      [...next].every((id) => collapsedIds.has(id))
    if (unchanged) {
      fitGraph(FIT_ANIMATION_MS)
      return
    }
    pendingFitRef.current = true
    setCollapsedIds(next)
  }

  const handleAddStage = () => {
    openSheet({ mode: 'create', nodeType: 'MAIN', parentId: null })
  }

  return (
    <div ref={canvasRef} className='relative h-full w-full'>
      <ReactFlow<KnowledgeFlowNode, KnowledgeFlowEdge>
        nodes={flowNodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        panOnDrag
        zoomOnScroll
        zoomOnDoubleClick={false}
        preventScrolling
        forceColorMode='light'
        onNodeClick={handleNodeClick}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.4}
          color='#d2d6dc'
        />
        <GraphToolbar
          hasCollapsed={hasCollapsed}
          hasStages={model.stageCount > 0}
          onFitView={handleFitView}
          onToggleAll={handleToggleAll}
          onAddStage={handleAddStage}
        />
        <Controls
          position='bottom-left'
          showFitView={false}
          showInteractive={false}
        />
      </ReactFlow>

      {model.stageCount === 0 && (
        <div className='pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6'>
          <div className='pointer-events-auto flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-dashed border-zinc-300 bg-white/95 px-8 py-10 text-center shadow-[0_12px_32px_-24px_rgba(15,23,42,0.3)]'>
            <div className='flex size-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500'>
              <Network className='size-5' />
            </div>
            <h2 className='text-base font-semibold'>这张图谱还没有阶段</h2>
            <p className='text-sm leading-6 text-zinc-500'>
              从第一个阶段开始，之后可以在每个阶段下添加左右交替展开的分支。
            </p>
            <Button
              type='button'
              size='sm'
              className='mt-1 gap-1.5 bg-[#123c30] text-[#f7f3e8] hover:bg-[#1b5141]'
              onClick={handleAddStage}
            >
              <Plus className='size-4' />
              新增阶段
            </Button>
          </div>
        </div>
      )}

      {sheet && (
        <NodeDetailSheet
          key={sheetKey}
          graphId={graphId}
          detail={detail}
          request={sheet}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  )
}
