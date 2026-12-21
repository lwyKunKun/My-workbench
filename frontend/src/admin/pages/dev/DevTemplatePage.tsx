import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addDevTemplate,
  deleteDevTemplate,
  listDevTemplate,
  updateDevTemplate,
  type DevTemplate,
} from '../../api/dev'

const PAGE_SIZE = 10

/** 模板库：AGENTS.md 等开发文档模板（对齐 personal-work dev/template） */
export default function DevTemplatePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<DevTemplate[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<DevTemplate | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listDevTemplate({
        title: title || undefined,
        status: status || undefined,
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
  }, [pageNum, title, status])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateDevTemplate(edit)
      else await addDevTemplate(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: DevTemplate) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除模板',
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
      await deleteDevTemplate([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="模板库"
      description="AGENTS.md 等开发文档模板（Markdown）"
      actions={
        <Button
          size="sm"
          onClick={() => setEdit({ title: '', content: '', status: '0', sort: 0 })}
        >
          ＋ 新增模板
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-[180px]"
            placeholder="标题"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select
            className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPageNum(1)
            }}
          >
            <option value="">全部状态</option>
            <option value="0">正常</option>
            <option value="1">停用</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPageNum(1)
              load()
            }}
            disabled={busy}
          >
            搜索
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setTitle('')
              setStatus('')
              setPageNum(1)
            }}
          >
            重置
          </Button>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-left">ID</th>
                <th className="p-2 text-left">标题</th>
                <th className="p-2 text-left">介绍</th>
                <th className="p-2 text-left">排序</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">创建人</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-t border-border">
                  <td className="p-2">{t.id}</td>
                  <td className="p-2 font-medium">{t.title}</td>
                  <td className="max-w-[280px] truncate p-2 text-muted-foreground">
                    {t.intro || '—'}
                  </td>
                  <td className="p-2 tabular-nums">{t.sort ?? 0}</td>
                  <td className="p-2">
                    <span
                      className={
                        t.status === '0'
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                    >
                      {t.status === '0' ? '正常' : '停用'}
                    </span>
                  </td>
                  <td className="p-2 text-muted-foreground">{t.createBy || '—'}</td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => setEdit({ ...t })}>
                      编辑
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(t)}
                    >
                      删
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无模板'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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

        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="max-h-[92dvh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑模板' : '新增模板'}</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    标题 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="如：AGENTS.md"
                    value={edit.title}
                    onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">介绍</label>
                  <Input
                    placeholder="可选"
                    value={edit.intro || ''}
                    onChange={(e) => setEdit({ ...edit, intro: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  内容（Markdown）<span className="text-destructive">*</span>
                </label>
                <textarea
                  className="min-h-[240px] w-full rounded-xl border border-input bg-muted p-3 font-mono text-xs"
                  placeholder="# 模板正文"
                  value={edit.content}
                  onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    排序
                    <span className="ms-1 font-normal text-muted-foreground/80">（越小越靠前）</span>
                  </label>
                  <Input
                    type="number"
                    value={edit.sort ?? 0}
                    onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">状态</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={edit.status || '0'}
                    onChange={(e) => setEdit({ ...edit, status: e.target.value })}
                  >
                    <option value="0">正常</option>
                    <option value="1">停用</option>
                  </select>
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
