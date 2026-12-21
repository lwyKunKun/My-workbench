import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addPromptCategory,
  deletePromptCategory,
  listPromptCategory,
  updatePromptCategory,
  type PromptCategory,
} from '../../api/prompt'

/** 提示词分类：扁平结构，不分页（对齐 personal-work prompt/category） */
export default function PromptCategoryPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<PromptCategory[]>([])
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<PromptCategory | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      setRows(await listPromptCategory({ name: name || undefined }))
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [name])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updatePromptCategory(edit)
      else await addPromptCategory(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: PromptCategory) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除分类',
      description: (
        <>
          确定删除分类「<span className="font-medium text-foreground">{row.name}</span>
          」？分类下存在提示词时将无法删除。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deletePromptCategory([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell
      title="提示词分类"
      description="提示词的扁平分类，供提示词页筛选归属"
      actions={
        <Button size="sm" onClick={() => setEdit({ name: '', sort: 0, status: '0' })}>
          ＋ 新增分类
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Input
            className="max-w-[200px]"
            placeholder="分类名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={load} disabled={busy}>
            搜索
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setName('')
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
                <th className="p-2 text-left">名称</th>
                <th className="p-2 text-left">图标</th>
                <th className="p-2 text-left">描述</th>
                <th className="p-2 text-left">排序</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="p-2">{c.id}</td>
                  <td className="p-2 font-medium">{c.name}</td>
                  <td className="p-2 font-mono text-xs">{c.icon || '—'}</td>
                  <td className="max-w-[240px] truncate p-2 text-muted-foreground">
                    {c.description || '—'}
                  </td>
                  <td className="p-2 tabular-nums">{c.sort ?? 0}</td>
                  <td className="p-2">
                    <span
                      className={
                        c.status === '0'
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                    >
                      {c.status === '0' ? '正常' : '停用'}
                    </span>
                  </td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => setEdit({ ...c })}>
                      编辑
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(c)}
                    >
                      删
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无分类'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">
                {edit.id ? '编辑分类' : '新增分类'}
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">分类名称</label>
                <Input
                  placeholder="如：写作助手"
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">图标</label>
                <Input
                  placeholder="lucide 图标名，可留空"
                  value={edit.icon || ''}
                  onChange={(e) => setEdit({ ...edit, icon: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">描述</label>
                <Input
                  placeholder="可选"
                  value={edit.description || ''}
                  onChange={(e) => setEdit({ ...edit, description: e.target.value })}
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
