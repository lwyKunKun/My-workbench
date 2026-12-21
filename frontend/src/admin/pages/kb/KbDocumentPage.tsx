import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import { listKbSpace, type KbSpace } from '../../api/kb'
import {
  deleteKbDocument,
  listKbDocument,
  uploadKbDocument,
  uploadKbDocumentText,
  type KbDocument,
} from '../../api/kb'

const PAGE_SIZE = 10

const INGEST_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: '待摄取', cls: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' },
  processing: { text: '摄取中', cls: 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400' },
  completed: { text: '完成', cls: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  failed: { text: '失败', cls: 'border-destructive/20 bg-destructive/10 text-destructive' },
}

/** 文档管理：上传摄取（一期 md/txt）、状态与失败原因、删除清向量 */
export default function KbDocumentPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [spaces, setSpaces] = useState<KbSpace[]>([])
  const [spaceId, setSpaceId] = useState<number | ''>('')
  const [rows, setRows] = useState<KbDocument[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [textInput, setTextInput] = useState<{ fileName: string; content: string } | null>(null)

  useEffect(() => {
    listKbSpace()
      .then((list) => {
        setSpaces(list)
        if (list.length > 0) setSpaceId((prev) => prev || (list[0].id as number))
      })
      .catch((e) => setErr(String(e instanceof Error ? e.message : e)))
  }, [])

  const load = useCallback(async () => {
    if (!spaceId) return
    setBusy(true)
    setErr('')
    try {
      const d = await listKbDocument({ spaceId: Number(spaceId), pageNum, pageSize: PAGE_SIZE })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [spaceId, pageNum])

  useEffect(() => {
    load()
  }, [load])

  async function onUpload(file: File) {
    if (!spaceId) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      const doc = await uploadKbDocument(Number(spaceId), file)
      setMsg(`已摄取「${doc.fileName}」，分块 ${doc.chunkCount} 条`)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function saveText() {
    if (!spaceId || !textInput) return
    setBusy(true)
    setErr('')
    try {
      const doc = await uploadKbDocumentText(Number(spaceId), textInput.fileName, textInput.content)
      setTextInput(null)
      setMsg(`已摄取「${doc.fileName}」，分块 ${doc.chunkCount} 条`)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: KbDocument) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除文档',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.fileName}</span>
          」？对应向量将一并删除。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteKbDocument([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell
      title="文档管理"
      description="上传 md/txt 文档自动分块向量化；摄取失败会保留原因"
      actions={
        <div className="flex gap-2">
          <label className={busy ? 'pointer-events-none opacity-50' : ''}>
            <input
              type="file"
              accept=".md,.txt,.markdown"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onUpload(f)
                e.target.value = ''
              }}
            />
            <span className="inline-flex h-8 cursor-pointer items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              ＋ 上传文档
            </span>
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={!spaceId}
            onClick={() => setTextInput({ fileName: '未命名.md', content: '' })}
          >
            ＋ 纯文本入库
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <select
            className="h-9 max-w-[220px] rounded-xl border border-input bg-muted px-3 text-sm"
            value={spaceId}
            onChange={(e) => {
              setSpaceId(Number(e.target.value))
              setPageNum(1)
            }}
          >
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            共 {total} 条 · 第 {pageNum}/{Math.max(1, Math.ceil(total / PAGE_SIZE))} 页
          </span>
          <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>
            上一页
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={pageNum >= Math.max(1, Math.ceil(total / PAGE_SIZE))}
            onClick={() => setPageNum((p) => p + 1)}
          >
            下一页
          </Button>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-left">ID</th>
                <th className="p-2 text-left">文件名</th>
                <th className="p-2 text-left">类型</th>
                <th className="p-2 text-left">大小</th>
                <th className="p-2 text-left">分块</th>
                <th className="p-2 text-left">摄取状态</th>
                <th className="p-2 text-left">失败原因</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const st = INGEST_LABEL[d.ingestStatus ?? ''] ?? { text: d.ingestStatus, cls: '' }
                return (
                  <tr key={d.id} className="border-t border-border">
                    <td className="p-2">{d.id}</td>
                    <td className="p-2 font-medium">{d.fileName}</td>
                    <td className="p-2 text-xs">{d.fileType}</td>
                    <td className="p-2 text-xs tabular-nums">
                      {d.fileSize ? `${(d.fileSize / 1024).toFixed(1)} KB` : '—'}
                    </td>
                    <td className="p-2 tabular-nums">{d.chunkCount}</td>
                    <td className="p-2">
                      <span className={`rounded border px-1.5 py-0.5 text-xs ${st.cls}`}>{st.text}</span>
                    </td>
                    <td className="max-w-[220px] truncate p-2 text-xs text-destructive" title={d.errorMsg ?? ''}>
                      {d.errorMsg || '—'}
                    </td>
                    <td className="p-2">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => onDelete(d)}
                      >
                        删
                      </Button>
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {spaceId ? (busy ? '加载中…' : '暂无文档，点右上角上传') : '请先创建空间'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {textInput && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setTextInput(null)}
          >
            <div
              className="w-full max-w-lg space-y-3 rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">纯文本入库</h3>
              <Input
                placeholder="文件名（如 FAQ.md）"
                value={textInput.fileName}
                onChange={(e) => setTextInput({ ...textInput, fileName: e.target.value })}
              />
              <textarea
                className="min-h-[200px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
                placeholder="文档内容"
                value={textInput.content}
                onChange={(e) => setTextInput({ ...textInput, content: e.target.value })}
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setTextInput(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={saveText}>
                  入库
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  )
}
