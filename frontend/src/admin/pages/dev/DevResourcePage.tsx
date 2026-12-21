import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import { listDictData } from '../../api/system'
import {
  addDevResource,
  deleteDevResource,
  listDevResource,
  updateDevResource,
  type DevResource,
} from '../../api/dev'

const PAGE_SIZE = 10

/** 工具收藏：Skill/Plugin/MCP 服务器（对齐 personal-work dev/resource；类型取字典 ai_tool） */
export default function DevResourcePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<DevResource[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [name, setName] = useState('')
  const [resourceType, setResourceType] = useState('')
  const [status, setStatus] = useState('')
  const [typeOptions, setTypeOptions] = useState<{ label: string; value: string }[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<DevResource | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listDevResource({
        name: name || undefined,
        resourceType: resourceType || undefined,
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
  }, [pageNum, name, resourceType, status])

  useEffect(() => {
    load()
  }, [load])

  // 类型下拉取字典 ai_tool
  useEffect(() => {
    listDictData('ai_tool')
      .then((list) =>
        setTypeOptions(list.map((d) => ({ label: d.dictLabel, value: d.dictValue })))
      )
      .catch(() => {})
  }, [])

  function typeLabel(value?: string) {
    return typeOptions.find((o) => o.value === value)?.label ?? value ?? '—'
  }

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateDevResource(edit)
      else await addDevResource(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: DevResource) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除收藏',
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
      await deleteDevResource([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="工具收藏"
      description="Skill / Plugin / MCP 服务器收藏（类型在字典管理 ai_tool 维护）"
      actions={
        <Button
          size="sm"
          onClick={() => setEdit({ name: '', resourceType: 'skill', address: '', status: '0', sort: 0 })}
        >
          ＋ 新增收藏
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-[180px]"
            placeholder="名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
            value={resourceType}
            onChange={(e) => {
              setResourceType(e.target.value)
              setPageNum(1)
            }}
          >
            <option value="">全部类型</option>
            {typeOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
              setName('')
              setResourceType('')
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
                <th className="p-2 text-left">名称</th>
                <th className="p-2 text-left">类型</th>
                <th className="p-2 text-left">介绍</th>
                <th className="p-2 text-left">地址</th>
                <th className="p-2 text-left">排序</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="p-2">{r.id}</td>
                  <td className="p-2 font-medium">{r.name}</td>
                  <td className="p-2 text-xs">{typeLabel(r.resourceType)}</td>
                  <td className="max-w-[220px] truncate p-2 text-muted-foreground">
                    {r.intro || '—'}
                  </td>
                  <td className="max-w-[200px] truncate p-2 font-mono text-xs">
                    <a href={r.address} target="_blank" rel="noreferrer" className="hover:underline">
                      {r.address}
                    </a>
                  </td>
                  <td className="p-2 tabular-nums">{r.sort ?? 0}</td>
                  <td className="p-2">
                    <span
                      className={
                        r.status === '0'
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                    >
                      {r.status === '0' ? '正常' : '停用'}
                    </span>
                  </td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => setEdit({ ...r })}>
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
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无收藏'}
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
              className="max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑收藏' : '新增收藏'}</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    名称 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="如：playwright MCP"
                    value={edit.name}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    类型 <span className="text-destructive">*</span>
                  </label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={edit.resourceType}
                    onChange={(e) => setEdit({ ...edit, resourceType: e.target.value })}
                  >
                    {typeOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  地址 <span className="text-destructive">*</span>
                </label>
                <Input
                  placeholder="仓库 / 链接 / 命令均可"
                  value={edit.address}
                  onChange={(e) => setEdit({ ...edit, address: e.target.value })}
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
