import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addFlashNote,
  convertFlashNote,
  deleteFlashNote,
  flashTags,
  listFlashNote,
  mergeFlashNotes,
  organizeFlashNote,
  pinFlashNote,
  updateFlashNote,
  type FlashNote,
  type TagStat,
} from '../../api/flash'

const PAGE_SIZE = 20

function fmtTime(v?: string) {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('zh-CN', { hour12: false })
}

function renderContent(text: string) {
  // 轻渲染：#标签 高亮 + [[note:id|title]] 双链占位（完整 markdown 渲染后续接）
  const parts: (string | { tag: string } | { wiki: string })[] = []
  const re = /#([^\s#]+)|\[\[note:(\d+)\|([^\]]*)]]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    if (m[1]) parts.push({ tag: m[1] })
    else parts.push({ wiki: m[3] ?? `笔记${m[2]}` })
    last = re.lastIndex
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts.map((p, i) => {
    if (typeof p === 'string') return <span key={i}>{p}</span>
    if ('tag' in p)
      return (
        <span key={i} className="mx-0.5 rounded bg-sky-500/10 px-1 text-sky-700 dark:text-sky-400">
          #{p.tag}
        </span>
      )
    return (
      <span key={i} className="mx-0.5 rounded bg-violet-500/10 px-1 text-violet-700 dark:text-violet-400">
        🔗 {p.wiki}
      </span>
    )
  })
}

/** 闪念/笔记（Blinko 风格卡片流；AI 合并/整理走模型中心绑定） */
export default function FlashNotePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<FlashNote[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [noteType, setNoteType] = useState<'FLASH' | 'NOTE' | ''>('FLASH')
  const [keyword, setKeyword] = useState('')
  const [tag, setTag] = useState('')
  const [tagStats, setTagStats] = useState<TagStat[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Partial<FlashNote> | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const kw = tag || keyword || undefined
      const d = await listFlashNote({
        noteType: noteType || undefined,
        keyword: kw,
        pageNum,
        pageSize: PAGE_SIZE,
      })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, noteType, keyword, tag])

  const loadTags = useCallback(async () => {
    try {
      setTagStats(await flashTags())
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadTags()
  }, [loadTags])

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateFlashNote(edit)
      else await addFlashNote(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
      await loadTags()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onMerge() {
    if (selected.size < 2) {
      setErr('请先勾选至少 2 条闪念')
      return
    }
    setBusy(true)
    setErr('')
    setMsg('AI 合并中…')
    try {
      const note = await mergeFlashNotes([...selected])
      setSelected(new Set())
      setMsg(`已合并为新笔记 #${note.id}`)
      setNoteType('NOTE')
      setPageNum(1)
      await load()
      await loadTags()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onOrganize(row: FlashNote) {
    if (!row.id) return
    setBusy(true)
    setErr('')
    setMsg('AI 整理中…')
    try {
      await organizeFlashNote(row.id)
      setMsg('整理完成')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: FlashNote) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除',
      description: <>确定删除这条内容？</>,
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteFlashNote([row.id])
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title={noteType === 'NOTE' ? '笔记' : '闪念'}
      description="卡片碎片流：#标签自动提取、[[note:id|标题]] 双链、AI 合并/整理（模型中心绑定后可用）"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={noteType === 'FLASH' ? 'default' : 'outline'}
            onClick={() => {
              setNoteType('FLASH')
              setPageNum(1)
            }}
          >
            闪念
          </Button>
          <Button
            size="sm"
            variant={noteType === 'NOTE' ? 'default' : 'outline'}
            onClick={() => {
              setNoteType('NOTE')
              setPageNum(1)
            }}
          >
            笔记
          </Button>
          {selected.size >= 2 && (
            <Button size="sm" variant="outline" onClick={onMerge} disabled={busy}>
              ✨ AI 合并（{selected.size}）
            </Button>
          )}
          <Button
            size="sm"
            onClick={() =>
              setEdit({ content: '', noteType: noteType || 'FLASH' })
            }
          >
            ＋ 新增
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-[220px]"
            placeholder="搜索内容/标签/标题"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPageNum(1)
            }}
          />
          {tagStats.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {tagStats.slice(0, 8).map((s) => (
                <button
                  key={s.tag}
                  type="button"
                  onClick={() => {
                    setTag((t) => (t === s.tag ? '' : s.tag))
                    setPageNum(1)
                  }}
                  className={
                    tag === s.tag
                      ? 'rounded-full border border-primary bg-primary px-2 py-0.5 text-xs text-primary-foreground'
                      : 'rounded-full border border-border bg-card px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted'
                  }
                >
                  #{s.tag} {s.count}
                </button>
              ))}
            </div>
          )}
          <span className="ms-auto text-xs text-muted-foreground">
            共 {total} 条 · 第 {pageNum}/{Math.max(1, pages)} 页
          </span>
          <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>
            上一页
          </Button>
          <Button size="xs" variant="outline" disabled={pageNum >= pages} onClick={() => setPageNum((p) => p + 1)}>
            下一页
          </Button>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="columns-1 gap-3 md:columns-2 xl:columns-3 [&>*]:mb-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className={
                'break-inside-avoid rounded-xl border border-border bg-card p-3 ' +
                (selected.has(r.id!) ? 'ring-2 ring-ring/40' : '')
              }
            >
              <div className="mb-1 flex items-center gap-1">
                <input
                  type="checkbox"
                  className="size-3.5 accent-[var(--primary)]"
                  checked={selected.has(r.id!)}
                  onChange={() => toggleSelect(r.id!)}
                  title="勾选用于 AI 合并"
                />
                {r.pinned === '1' && <span title="已置顶">📌</span>}
                <span className="text-xs text-muted-foreground">{fmtTime(r.createTime)}</span>
                {r.source === 'merge' && (
                  <span className="rounded border border-violet-500/20 bg-violet-500/10 px-1 text-xs text-violet-700 dark:text-violet-400">
                    合并
                  </span>
                )}
                <div className="ms-auto flex gap-1">
                  <Button size="xs" variant="ghost" title={r.pinned === '1' ? '取消置顶' : '置顶'} onClick={() => pinFlashNote(r.id!).then(load)}>
                    {r.pinned === '1' ? '取消置顶' : '置顶'}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setEdit({ ...r })}>
                    编辑
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => onDelete(r)}
                  >
                    删
                  </Button>
                </div>
              </div>
              <div className="text-sm leading-relaxed">{renderContent(r.content)}</div>
              <div className="mt-2 flex items-center gap-1 border-t border-border pt-2">
                {r.noteType === 'FLASH' ? (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => convertFlashNote(r.id!).then(() => load())}
                  >
                    → 转笔记
                  </Button>
                ) : (
                  <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                    笔记
                  </span>
                )}
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onOrganize(r)}
                  disabled={busy}
                  title="AI 整理重写正文"
                >
                  ✨ AI 整理
                </Button>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="col-span-full p-6 text-center text-sm text-muted-foreground">
              {busy ? '加载中…' : '暂无内容'}
            </div>
          )}
        </div>

        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="w-full max-w-lg space-y-3 rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑' : '新增'}</h3>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  内容（支持 #标签 与 [[note:id|标题]] 双链）
                </label>
                <textarea
                  className="min-h-[160px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
                  value={edit.content ?? ''}
                  onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">类型</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={edit.noteType ?? 'FLASH'}
                    onChange={(e) => setEdit({ ...edit, noteType: e.target.value })}
                  >
                    <option value="FLASH">闪念</option>
                    <option value="NOTE">笔记</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">标题（可选）</label>
                  <Input
                    value={edit.title ?? ''}
                    onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEdit(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={save}>
                  保存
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
