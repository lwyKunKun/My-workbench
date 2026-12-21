import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addKbSpace,
  deleteKbSpace,
  listKbSpace,
  updateKbSpace,
  type KbSpace,
} from '../../api/kb'

/** 知识库空间管理（对齐 personal-work kb/space；向量维度 1024 全局统一） */
export default function KbSpacePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<KbSpace[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Partial<KbSpace> | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      setRows(await listKbSpace())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateKbSpace(edit)
      else await addKbSpace(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: KbSpace) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除空间',
      description: (
        <>
          确定删除空间「<span className="font-medium text-foreground">{row.name}</span>
          」？请先删除空间下的文档，否则对应向量不会被清理。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteKbSpace([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell
      title="空间管理"
      description="知识库空间：分块/检索参数按空间配置；向量维度统一 1024"
      actions={
        <Button
          size="sm"
          onClick={() =>
            setEdit({
              name: '',
              description: '',
              chunkSize: 800,
              chunkOverlap: 100,
              topK: 5,
              status: '0',
            })
          }
        >
          ＋ 新增空间
        </Button>
      }
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-left">ID</th>
                <th className="p-2 text-left">名称</th>
                <th className="p-2 text-left">描述</th>
                <th className="p-2 text-left">分块大小</th>
                <th className="p-2 text-left">重叠</th>
                <th className="p-2 text-left">Top-K</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t border-border">
                  <td className="p-2">{s.id}</td>
                  <td className="p-2 font-medium">{s.name}</td>
                  <td className="max-w-[240px] truncate p-2 text-muted-foreground">
                    {s.description || '—'}
                  </td>
                  <td className="p-2 tabular-nums">{s.chunkSize}</td>
                  <td className="p-2 tabular-nums">{s.chunkOverlap}</td>
                  <td className="p-2 tabular-nums">{s.topK}</td>
                  <td className="p-2">
                    <span
                      className={
                        s.status === '0'
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                    >
                      {s.status === '0' ? '正常' : '停用'}
                    </span>
                  </td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => setEdit({ ...s })}>
                      编辑
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(s)}
                    >
                      删
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无空间'}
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
              className="max-h-[92dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑空间' : '新增空间'}</h3>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  名称 <span className="text-destructive">*</span>
                </label>
                <Input
                  value={edit.name ?? ''}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">描述</label>
                <Input
                  value={edit.description ?? ''}
                  onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">分块大小</label>
                  <Input
                    type="number"
                    value={edit.chunkSize ?? 800}
                    onChange={(e) => setEdit({ ...edit, chunkSize: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">重叠</label>
                  <Input
                    type="number"
                    value={edit.chunkOverlap ?? 100}
                    onChange={(e) => setEdit({ ...edit, chunkOverlap: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Top-K</label>
                  <Input
                    type="number"
                    value={edit.topK ?? 5}
                    onChange={(e) => setEdit({ ...edit, topK: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">状态</label>
                <select
                  className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                  value={edit.status ?? '0'}
                  onChange={(e) => setEdit({ ...edit, status: e.target.value })}
                >
                  <option value="0">正常</option>
                  <option value="1">停用</option>
                </select>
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
