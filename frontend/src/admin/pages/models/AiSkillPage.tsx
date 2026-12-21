import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addAiSkill,
  changeAiSkillEnabled,
  deleteAiSkill,
  listAiSkill,
  updateAiSkill,
  type AiSkill,
} from '../../api/ai'

const PAGE_SIZE = 10

/** AI Skills：主对话按需加载的提示词能力包（对齐 personal-work models/skills） */
export default function AiSkillPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<AiSkill[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<AiSkill | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listAiSkill({ name: name || undefined, pageNum, pageSize: PAGE_SIZE })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, name])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateAiSkill(edit)
      else await addAiSkill(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onToggle(row: AiSkill) {
    if (!row.id) return
    try {
      await changeAiSkillEnabled(row.id, !row.enabled)
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDelete(row: AiSkill) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除 Skill',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.name}</span>」？
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteAiSkill(row.id)
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="AI Skills"
      description="主对话按需加载的提示词能力包（模型调用 load_skill 后载入正文）"
      actions={
        <Button
          size="sm"
          onClick={() => setEdit({ name: '', description: '', content: '', enabled: true, sortOrder: 0 })}
        >
          ＋ 新增 Skill
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Input
            className="max-w-[200px]"
            placeholder="名称"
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
                <th className="p-2 text-left">名称</th>
                <th className="p-2 text-left">说明</th>
                <th className="p-2 text-left">排序</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t border-border">
                  <td className="p-2">{s.id}</td>
                  <td className="p-2">
                    <span className="font-mono text-xs font-medium">{s.name}</span>
                  </td>
                  <td className="max-w-[320px] truncate p-2 text-muted-foreground">
                    {s.description || '—'}
                  </td>
                  <td className="p-2 tabular-nums">{s.sortOrder ?? 0}</td>
                  <td className="p-2">
                    <button
                      type="button"
                      className={
                        s.enabled
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                      onClick={() => onToggle(s)}
                    >
                      {s.enabled ? '启用' : '停用'}
                    </button>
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
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无 Skill'}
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
              <h3 className="text-base font-semibold">{edit.id ? '编辑 Skill' : '新增 Skill'}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    名称 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="小写字母/数字/下划线/中划线"
                    value={edit.name}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">排序</label>
                  <Input
                    type="number"
                    value={edit.sortOrder ?? 0}
                    onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  说明（用途与触发条件，注入 System Prompt 目录）
                </label>
                <Input
                  placeholder="如：需要查询 A 股行情时使用"
                  value={edit.description || ''}
                  onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  正文（Markdown）<span className="text-destructive">*</span>
                </label>
                <textarea
                  className="min-h-[200px] w-full rounded-xl border border-input bg-muted p-3 font-mono text-xs"
                  value={edit.content}
                  onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                />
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
