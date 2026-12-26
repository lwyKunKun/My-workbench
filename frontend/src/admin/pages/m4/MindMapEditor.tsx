import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import MindElixir, { type MindElixirData } from 'mind-elixir'
import { exportImageBlob } from '@mind-elixir/export-mindmap'
import 'mind-elixir/style.css'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { addMindMap, getMindMap, mapDataToOutline, updateMindMap, type MindMap } from '../../api/mindmap'

const EMPTY_META: Partial<MindMap> = {
  title: '未命名导图',
  summary: '',
  tags: '',
  syncRag: '0',
}

/**
 * 全屏思维导图编辑器（mind-elixir 6）：
 * 操作即自动保存（防抖 1.2s）；支持导出 JSON / Markdown 大纲。
 * 兼容列表页跳转的 ?id= 查询参数与路径 :id 参数。
 */
export default function MindMapEditor() {
  const { id: pathId } = useParams()
  const [searchParams] = useSearchParams()
  const queryId = searchParams.get('id')
  const rawId = pathId ?? queryId
  const mapId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null
  const nav = useNavigate()
  const elRef = useRef<HTMLDivElement | null>(null)
  const instanceRef = useRef<MindElixir | null>(null)
  const [meta, setMeta] = useState<Partial<MindMap>>({ ...EMPTY_META })
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const metaRef = useRef<Partial<MindMap>>({ ...EMPTY_META })
  const dirtyRef = useRef(false)
  const savingRef = useRef(false)
  const pendingRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mapIdRef = useRef<number | null>(mapId)
  /** 真正落库：始终读取最新 metaRef，避免防抖/监听器闭包捕获旧标题与摘要 */
  const persist = useCallback(async (silent = false) => {
    const instance = instanceRef.current
    if (!instance) return
    if (!silent) setSaveState('saving')
    dirtyRef.current = false
    const mapData = instance.getDataString()
    const nodeCount: number = countTopics(instance.nodeData as unknown as TopicNode)
    const payload = { ...metaRef.current, mapData, nodeCount }
    try {
      if (mapIdRef.current) {
        const saved = await updateMindMap({ id: mapIdRef.current, ...payload })
        mapIdRef.current = saved.id ?? mapIdRef.current
      } else {
        const saved = await addMindMap(payload)
        if (saved.id != null) {
          mapIdRef.current = saved.id
          // 仅更新浏览器地址栏（不触发路由 state 变化与画布重载），刷新/分享链接可找回该图
          const url = new URL(window.location.href)
          url.searchParams.set('id', String(saved.id))
          window.history.replaceState(window.history.state, '', url.toString())
        }
      }
      if (!silent) setSaveState('saved')
    } catch (e) {
      dirtyRef.current = true
      if (!silent) {
        setSaveState('idle')
        window.alert(String(e instanceof Error ? e.message : e))
      }
    }
  }, [])

  const scheduleSaveRef = useRef<() => void>(() => {})

  /** 串行保存：保存期间产生的修改在完成后补存一次 */
  const save = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (savingRef.current) {
      pendingRef.current = true
      return
    }
    savingRef.current = true
    try {
      await persist()
    } finally {
      savingRef.current = false
      if (pendingRef.current || dirtyRef.current) {
        pendingRef.current = false
        scheduleSaveRef.current()
      }
    }
  }, [persist])

  /** 操作后 1.2s 防抖自动保存 */
  const scheduleSave = useCallback(() => {
    dirtyRef.current = true
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      if (dirtyRef.current) void save()
    }, 1200)
  }, [save])
  scheduleSaveRef.current = scheduleSave

  useEffect(() => {
    let cancelled = false
    mapIdRef.current = mapId
    dirtyRef.current = false
    metaRef.current = { ...EMPTY_META }
    setMeta({ ...EMPTY_META })

    async function boot() {
      let data = ''
      let nextMeta: Partial<MindMap> = { ...EMPTY_META }
      if (mapId) {
        const m = await getMindMap(mapId)
        if (cancelled) return
        nextMeta = {
          title: m.title,
          summary: m.summary ?? '',
          tags: m.tags ?? '',
          syncRag: m.syncRag ?? '0',
        }
        data = m.mapData ?? ''
      }
      if (cancelled || !elRef.current) return
      metaRef.current = nextMeta
      setMeta(nextMeta)
      dirtyRef.current = false

      if (elRef.current) elRef.current.innerHTML = ''
      const instance = new MindElixir({
        el: elRef.current,
        direction: MindElixir.SIDE,
        editable: true,
        contextMenu: true,
        toolBar: true,
        keypress: true,
        theme: {
          name: 'Workbench',
          palette: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6'],
        },
      })
      const initData: MindElixirData = data
        ? (JSON.parse(data) as MindElixirData)
        : (MindElixir.new('中心主题') as MindElixirData)
      instance.init(initData)
      instance.bus.addListener('operation', () => scheduleSaveRef.current())
      instanceRef.current = instance
    }
    void boot().catch((e) => window.alert(String(e instanceof Error ? e.message : e)))
    return () => {
      cancelled = true
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      // 切换导图或离开页面前，把最后 1.2s 内未落库的修改立即保存（使用卸载前的实例快照）
      const inst = instanceRef.current
      if (dirtyRef.current && inst) {
        const mapData = inst.getDataString()
        const payload = {
          ...metaRef.current,
          mapData,
          nodeCount: countTopics(inst.nodeData as unknown as TopicNode),
        }
        const idAtLeave = mapIdRef.current
        if (idAtLeave) {
          void updateMindMap({ id: idAtLeave, ...payload }).catch(() => {})
        } else {
          void addMindMap(payload).catch(() => {})
        }
      }
      instanceRef.current = null
      dirtyRef.current = false
    }
  }, [mapId, persist])

  /** meta 变更（标题/摘要等）也触发防抖保存 */
  const onMetaChange = (patch: Partial<MindMap>) => {
    metaRef.current = { ...metaRef.current, ...patch }
    setMeta(metaRef.current)
    scheduleSave()
  }

  function exportJson() {
    const instance = instanceRef.current
    if (!instance) return
    const blob = new Blob([instance.getDataString()], { type: 'application/json' })
    download(blob, `${meta.title || '导图'}.json`)
  }

  function exportOutline() {
    const instance = instanceRef.current
    if (!instance) return
    const md = mapDataToOutline(instance.getDataString())
    const blob = new Blob([md], { type: 'text/markdown' })
    download(blob, `${meta.title || '导图'}-大纲.md`)
  }

  /** 导出高清 PNG：先适配缩放再 3x 渲染（白底） */
  async function exportPng() {
    const instance = instanceRef.current
    if (!instance) return
    try {
      instance.scaleFit?.()
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      const blob = await exportImageBlob(instance, 'png', {
        watermarkEnabled: false,
        scale: 3,
        backgroundColor: '#ffffff',
      })
      download(blob, `${meta.title || '导图'}.png`)
    } catch (e) {
      window.alert('PNG 导出失败：' + String(e instanceof Error ? e.message : e))
    }
  }

  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-h-svh flex-col">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card p-3">
        <Button size="sm" variant="ghost" onClick={() => nav('/admin/mind/mindmap')}>
          ← 返回列表
        </Button>
        <Input
          className="h-8 max-w-[240px]"
          value={meta.title ?? ''}
          onChange={(e) => onMetaChange({ title: e.target.value })}
          placeholder="导图标题"
        />
        <Input
          className="h-8 max-w-[180px]"
          value={meta.tags ?? ''}
          onChange={(e) => onMetaChange({ tags: e.target.value })}
          placeholder="标签（逗号分隔）"
        />
        <Input
          className="h-8 max-w-[220px]"
          value={meta.summary ?? ''}
          onChange={(e) => onMetaChange({ summary: e.target.value })}
          placeholder="摘要"
        />
        <span className="ms-auto text-xs text-muted-foreground">
          {saveState === 'saving' ? '保存中…' : saveState === 'saved' ? '已自动保存' : ''}
        </span>
        <Button size="sm" variant="outline" onClick={exportJson}>
          导出 JSON
        </Button>
        <Button size="sm" variant="outline" onClick={exportOutline}>
          导出大纲 MD
        </Button>
        <Button size="sm" variant="outline" onClick={() => void exportPng()}>
          导出 PNG
        </Button>
        <Button size="sm" onClick={save}>
          保存
        </Button>
      </div>

      {/* 画布 */}
      <div ref={elRef} className="min-h-0 flex-1 bg-background" />

      <p className="border-t border-border bg-card p-2 text-center text-xs text-muted-foreground">
        Tab/Enter 新增子节点 · Delete 删除 · 拖拽移动 · 右键菜单 · 操作后自动保存
      </p>
    </div>
  )
}

type TopicNode = { topic?: string; children?: TopicNode[] }

function countTopics(node: TopicNode): number {
  let n = node.topic ? 1 : 0
  for (const c of node.children ?? []) {
    n += countTopics(c)
  }
  return n
}
