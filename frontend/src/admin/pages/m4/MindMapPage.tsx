import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addMindMap,
  defaultMindMapData,
  deleteMindMap,
  listMindMap,
  type MindMap,
} from '../../api/mindmap'

const PAGE_SIZE = 12

function fmtTime(v?: string) {
  if (!v) return '-'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('zh-CN', { hour12: false }).slice(0, 16)
}

/** 思维导图列表（对齐 personal-work /mindmap 控制台；新建/编辑进全屏编辑器） */
export default function MindMapPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const nav = useNavigate()
  const [rows, setRows] = useState<MindMap[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listMindMap({ keyword: keyword || undefined, pageNum, pageSize: PAGE_SIZE })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, keyword])

  useEffect(() => {
    load()
  }, [load])

  async function onCreate() {
    try {
      const created = await addMindMap({
        title: '未命名导图',
        mapData: defaultMindMapData('中心主题'),
      })
      if (created.id) nav(`/admin/mind/mindmap/editor?id=${created.id}`)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDelete(row: MindMap) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除导图',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.title}</span>」？
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteMindMap([row.id])
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="思维导图管理"
      description="mind-elixir 编辑器；操作自动保存，支持导出 JSON 与 Markdown 大纲"
      actions={
        <Button size="sm" onClick={onCreate}>
          ＋ 新建导图
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Input
            className="max-w-[220px]"
            placeholder="标题/摘要/标签"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={load} disabled={busy}>
            搜索
          </Button>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((m) => (
            <div
              key={m.id}
              className="group cursor-pointer rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/40"
              onClick={() => nav(`/admin/mind/mindmap/editor?id=${m.id}`)}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold">{m.title}</span>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive opacity-0 transition-opacity group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(m)
                  }}
                >
                  删
                </Button>
              </div>
              {m.summary && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.summary}</p>
              )}
              {m.tags && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {m.tags.split(',').map((t) => (
                    <span
                      key={t}
                      className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                    >
                      #{t.trim()}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{m.nodeCount} 节点</span>
                <span>{fmtTime(m.updateTime || m.createTime)}</span>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="col-span-full rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {busy ? '加载中…' : '暂无导图，点右上角新建'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            共 {total} 条 · 第 {pageNum}/{pages} 页
          </span>
          <Button
            size="xs"
            variant="outline"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => p - 1)}
          >
            上一页
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={pageNum >= pages}
            onClick={() => setPageNum((p) => p + 1)}
          >
            下一页
          </Button>
        </div>
      </div>
      {confirmDialog}
    </PageShell>
  )
}
