import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import { addGraph, deleteGraph, listGraphs, type KnowledgeGraph } from '../../api/graph'

/** 知识图谱列表（137；点击进画布页） */
export default function GraphListPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const nav = useNavigate()
  const [rows, setRows] = useState<KnowledgeGraph[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      setRows(await listGraphs())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  /** 新建：填标题简介 → 建空图 → 进画布页再 AI 生成或手加节点 */
  async function onCreate() {
    if (!creating) return
    setCreating(false)
    try {
      const g = await addGraph({
        title: newTitle.trim() || '未命名图谱',
        description: '',
      })
      setNewTitle('')
      if (g.id) nav(`/admin/mind/graph/${g.id}`)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDelete(row: KnowledgeGraph) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除图谱',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.title}</span>
          」及其全部节点？
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteGraph(row.id)
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell
      title="知识图谱"
      description="主轴树状路线图；支持 AI 一键生成草案（图谱规划）"
      actions={
        <Button size="sm" onClick={() => setCreating(true)}>
          ＋ 新建图谱
        </Button>
      }
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {creating && (
          <div className="max-w-md space-y-3 rounded-2xl border border-border bg-card p-5">
            <h3 className="text-base font-semibold">新建图谱</h3>
            <Input
              placeholder="图谱标题"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onCreate()}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreating(false)}>
                取消
              </Button>
              <Button onClick={onCreate}>创建</Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((g) => (
            <div
              key={g.id}
              className="group cursor-pointer rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/40"
              onClick={() => nav(`/admin/mind/graph/${g.id}`)}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold">{g.title}</span>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive opacity-0 transition-opacity group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(g)
                  }}
                >
                  删
                </Button>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {g.description || '—'}
              </p>
              <div className="mt-2 text-xs text-muted-foreground">
                {g.createTime ? new Date(g.createTime).toLocaleString('zh-CN', { hour12: false }) : ''}
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="col-span-full rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {busy ? '加载中…' : '暂无图谱'}
            </div>
          )}
        </div>
      </div>
      {confirmDialog}
    </PageShell>
  )
}
