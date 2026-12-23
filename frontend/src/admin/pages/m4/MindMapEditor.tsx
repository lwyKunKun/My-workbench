import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import MindElixir, { type MindElixirData } from 'mind-elixir'
import { exportImageBlob } from '@mind-elixir/export-mindmap'
import 'mind-elixir/style.css'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { addMindMap, getMindMap, mapDataToOutline, updateMindMap, type MindMap } from '../../api/mindmap'

/**
 * 全屏思维导图编辑器（mind-elixir 6）：
 * 操作即自动保存（防抖 1.2s）；支持导出 JSON / Markdown 大纲。
 */
export default function MindMapEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const elRef = useRef<HTMLDivElement | null>(null)
  const instanceRef = useRef<MindElixir | null>(null)
  const [meta, setMeta] = useState<Partial<MindMap>>({
    title: '未命名导图',
    summary: '',
    tags: '',
    syncRag: '0',
  })
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const dirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mapIdRef = useRef<number | null>(id ? Number(id) : null)

  const save = useCallback(async () => {
    const instance = instanceRef.current
    if (!instance) return
    setSaveState('saving')
    const mapData = instance.getDataString()
    const nodeCount: number = countTopics(instance.nodeData as unknown as TopicNode)
    const payload = { ...meta, mapData, nodeCount }
    try {
      if (mapIdRef.current) {
        const saved = await updateMindMap({ id: mapIdRef.current, ...payload })
        mapIdRef.current = saved.id ?? mapIdRef.current
      } else {
        const saved = await addMindMap(payload)
        mapIdRef.current = saved.id ?? mapIdRef.current
      }
      setSaveState('saved')
    } catch (e) {
      setSaveState('idle')
      window.alert(String(e instanceof Error ? e.message : e))
    }
  }, [meta])

  /** 操作后 1.2s 防抖自动保存 */
  const scheduleSave = useCallback(() => {
    dirtyRef.current = true
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      if (dirtyRef.current) void save()
      dirtyRef.current = false
    }, 1200)
  }, [save])

  useEffect(() => {
    let cancelled = false
    async function boot() {
      let data: string
      if (mapIdRef.current) {
        const m = await getMindMap(mapIdRef.current!)
        if (cancelled) return
        setMeta({
          title: m.title,
          summary: m.summary ?? '',
          tags: m.tags ?? '',
          syncRag: m.syncRag ?? '0',
        })
        data = m.mapData ?? ''
      } else {
        data = ''
      }
      if (cancelled || !elRef.current) return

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
      instance.bus.addListener('operation', () => scheduleSave())
      instanceRef.current = instance
    }
    void boot().catch((e) => window.alert(String(e instanceof Error ? e.message : e)))
    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
      instanceRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** meta 变更（标题/摘要等）也触发防抖保存 */
  const onMetaChange = (patch: Partial<MindMap>) => {
    setMeta((m) => ({ ...m, ...patch }))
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
