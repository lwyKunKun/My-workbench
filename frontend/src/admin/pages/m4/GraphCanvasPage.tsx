import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Background,
  Controls,
  ReactFlow,
  type Edge,
  type Node as FlowNode,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { useConfirm } from '@/admin/hooks/use-confirm'
import {
  addGraphNode,
  deleteGraphNode,
  generateGraphPlan,
  getGraph,
  updateGraphNode,
  type KnowledgeNode,
} from '../../api/graph'

type TreeNode = KnowledgeNode & { children: TreeNode[] }

/** 由邻接表构建树（孤儿节点挂到最近可用父级/根） */
function buildTree(list: KnowledgeNode[]): TreeNode[] {
  const map = new Map<number, TreeNode>()
  list.forEach((n) => map.set(n.id!, { ...n, children: [] }))
  const roots: TreeNode[] = []
  for (const n of map.values()) {
    const parent = n.parentId ? map.get(n.parentId) : undefined
    if (!n.parentId || n.nodeType === 'MAIN') roots.push(n)
    else if (parent) parent.children.push(n)
    else roots.push(n)
  }
  // MAIN 之外的散落根作为独立树追加
  return roots
}

/** 简单分层布局：x=深度，y=同深度序号 */
function layoutTree(roots: TreeNode[]): { nodes: FlowNode[]; edges: Edge[] } {
  const nodes: FlowNode[] = []
  const edges: Edge[] = []
  let leafCursor = 0

  function walk(n: TreeNode, depth: number): number {
    const children = n.children
    let y: number
    if (children.length === 0) {
      y = leafCursor++
    } else {
      const ys = children.map((c) => walk(c, depth + 1))
      y = (Math.min(...ys) + Math.max(...ys)) / 2
    }
    const isMain = n.nodeType === 'MAIN'
    nodes.push({
      id: String(n.id),
      position: { x: depth * 300, y: y * 110 },
      data: {
        label: `${isMain ? '★ ' : ''}${n.title}${n.badgeText ? `（${n.badgeText}）` : ''}`,
        raw: n,
      },
      style: {
        width: 260,
        padding: '10px 12px',
        borderRadius: 12,
        border: isMain ? '2px solid #3b82f6' : '1px solid var(--border, #e5e5e7)',
        background: n.highlighted === '1' ? 'rgba(59,130,246,0.08)' : '#fff',
        fontSize: 13,
        fontWeight: isMain ? 700 : 400,
      },
    })
    for (const c of children) {
      edges.push({
        id: `${n.id}-${c.id}`,
        source: String(n.id),
        target: String(c.id),
        animated: false,
        style: { stroke: '#c4c4c8' },
      })
    }
    return y
  }

  for (const r of roots) walk(r, 0)
  return { nodes, edges }
}

/** 图谱画布：React Flow 树形渲染 + 节点编辑 + AI 生成草案（graph_plan） */
export default function GraphCanvasPage() {
  const { graphId } = useParams()
  const nav = useNavigate()
  const { confirm, dialog: confirmDialog } = useConfirm()
  const gid = Number(graphId)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [nodes, setFlowNodes] = useState<FlowNode[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [selected, setSelected] = useState<KnowledgeNode | null>(null)
  const [planTopic, setPlanTopic] = useState('')
  const [planReq, setPlanReq] = useState('')
  const [showPlan, setShowPlan] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setErr('')
    try {
      const g = await getGraph(gid)
      setTitle(g.title)
      setDescription(g.description)
      const layout = layoutTree(buildTree(g.nodes ?? []))
      setFlowNodes(layout.nodes)
      setEdges(layout.edges)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [gid])

  useEffect(() => {
    load()
  }, [load])

  function onNodeClick(flowNode: FlowNode) {
    setSelected(flowNode.data.raw as KnowledgeNode)
  }

  async function onGenerate() {
    setBusy(true)
    setErr('')
    setMsg('AI 生成草案中…（覆盖现有节点）')
    try {
      await generateGraphPlan(gid, planTopic, planReq)
      setShowPlan(false)
      setMsg('草案已生成')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function saveNode() {
    if (!selected) return
    setBusy(true)
    setErr('')
    try {
      await updateGraphNode(gid, selected.id!, selected)
      setMsg('节点已保存')
      setSelected(null)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function addChild() {
    if (!selected) return
    setBusy(true)
    setErr('')
    try {
      const child = await addGraphNode(gid, {
        parentId: selected.id,
        nodeType: 'BRANCH',
        title: '新分支',
        summary: '',
      })
      setMsg(`已加分支 #${child.id}`)
      setSelected(null)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function deleteNode() {
    if (!selected?.id) return
    const ok = await confirm({
      title: '删除节点',
      description: <>子节点将上提一级，确认删除「{selected.title}」？</>,
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    setErr('')
    try {
      await deleteGraphNode(gid, selected.id)
      setMsg('已删除')
      setSelected(null)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  const nodeCount = useMemo(() => nodes.length, [nodes])

  return (
    <div className="flex min-h-svh flex-col">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card p-3">
        <Button size="sm" variant="ghost" onClick={() => nav('/admin/mind/graph')}>
          ← 返回列表
        </Button>
        <Input
          className="h-8 max-w-[240px]"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={async () => {
            const { updateGraph } = await import('../../api/graph')
            await updateGraph(gid, { title, description })
          }}
        />
        <Input
          className="h-8 max-w-[260px]"
          value={description}
          placeholder="图谱简介"
          onChange={(e) => setDescription(e.target.value)}
          onBlur={async () => {
            const { updateGraph } = await import('../../api/graph')
            await updateGraph(gid, { title, description })
          }}
        />
        <span className="text-xs text-muted-foreground">{nodeCount} 节点</span>
        <div className="ms-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowPlan((v) => !v)}>
            ✨ AI 生成草案
          </Button>
        </div>
      </div>

      {/* AI 生成面板 */}
      {showPlan && (
        <div className="space-y-2 border-b border-border bg-card p-3">
          <div className="flex flex-wrap gap-2">
            <Input
              className="max-w-[240px]"
              placeholder="聚焦主题（可选）"
              value={planTopic}
              onChange={(e) => setPlanTopic(e.target.value)}
            />
            <Input
              className="max-w-[360px]"
              placeholder="要求（可选，如：面向后端工程师，10 个节点以内）"
              value={planReq}
              onChange={(e) => setPlanReq(e.target.value)}
            />
            <Button size="sm" onClick={onGenerate} disabled={busy}>
              生成（覆盖现有节点）
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowPlan(false)}>
              收起
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            走「模型中心 → 功能模型」的图谱规划（graph_plan）绑定模型；生成会覆盖现有节点。
          </p>
        </div>
      )}

      {err && <p className="bg-destructive/5 p-2 text-xs text-destructive">{err}</p>}
      {msg && <p className="bg-emerald-500/5 p-2 text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

      {/* 画布 + 侧栏 */}
      <div className="relative flex min-h-0 flex-1">
        <div className="h-[calc(100svh-8.5rem)] min-h-[420px] w-full">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            minZoom={0.2}
            onNodeClick={(_, n) => onNodeClick(n)}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        {/* 节点编辑侧栏 */}
        {selected && (
          <div className="absolute end-3 top-3 z-10 w-80 space-y-3 rounded-2xl border border-border bg-card p-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {selected.nodeType === 'MAIN' ? '★ 根节点' : '分支节点'}
              </h3>
              <Button size="xs" variant="ghost" onClick={() => setSelected(null)}>
                ✕
              </Button>
            </div>
            <Input
              placeholder="标题"
              value={selected.title}
              onChange={(e) => setSelected({ ...selected, title: e.target.value })}
            />
            <Input
              placeholder="徽标（如 阶段1）"
              value={selected.badgeText ?? ''}
              onChange={(e) => setSelected({ ...selected, badgeText: e.target.value })}
            />
            <Input
              placeholder="分类"
              value={selected.category ?? ''}
              onChange={(e) => setSelected({ ...selected, category: e.target.value })}
            />
            <textarea
              className="min-h-[60px] w-full rounded-xl border border-input bg-muted p-2 text-sm"
              placeholder="一句话说明"
              value={selected.summary ?? ''}
              onChange={(e) => setSelected({ ...selected, summary: e.target.value })}
            />
            <textarea
              className="min-h-[80px] w-full rounded-xl border border-input bg-muted p-2 text-sm"
              placeholder="详情（Markdown）"
              value={selected.content ?? ''}
              onChange={(e) => setSelected({ ...selected, content: e.target.value })}
            />
            <Input
              placeholder="标签（逗号分隔）"
              value={selected.tags ?? ''}
              onChange={(e) => setSelected({ ...selected, tags: e.target.value })}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={saveNode} disabled={busy}>
                保存
              </Button>
              <Button size="sm" variant="outline" onClick={addChild} disabled={busy}>
                ＋ 加分支
              </Button>
              {selected.nodeType !== 'MAIN' && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={deleteNode}
                  disabled={busy}
                >
                  删除
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">子节点删除时自动上提一级。</p>
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  )
}
