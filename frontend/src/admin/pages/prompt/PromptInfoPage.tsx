import { useCallback, useEffect, useState } from 'react'
import { listDictData, type DictData } from '../../api/system'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { ListPagination } from '@/admin/components/list-pagination'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addPrompt,
  deletePrompt,
  getPrompt,
  listPrompt,
  listPromptCategory,
  promptSourceText,
  promptTypeText,
  updatePrompt,
  type PromptCategory,
  type PromptInfo,
  type PromptLink,
} from '../../api/prompt'


/** 提示词管理：分页列表 + 编辑弹窗（含图片/链接，对齐 personal-work prompt/info） */
export default function PromptInfoPage() {
  const [pageSize, setPageSize] = useState(10)
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [typeDict, setTypeDict] = useState<DictData[]>([])
  const [sourceDict, setSourceDict] = useState<DictData[]>([])

  const typeText: Record<string, string> = {
    ...promptTypeText,
    ...Object.fromEntries(typeDict.map((d) => [d.dictValue, d.dictLabel] as [string, string])),
  }
  const sourceText: Record<string, string> = {
    ...promptSourceText,
    ...Object.fromEntries(sourceDict.map((d) => [d.dictValue, d.dictLabel] as [string, string])),
  }

  const loadDicts = useCallback(async () => {
    try {
      const [ts, ss] = await Promise.all([listDictData('prompt_type'), listDictData('prompt_source')])
      setTypeDict(ts ?? [])
      setSourceDict(ss ?? [])
    } catch { /* 字典拉取失败时回退内置映射 */ }
  }, [])

  useEffect(() => {
    loadDicts()
  }, [loadDicts])
  const [rows, setRows] = useState<PromptInfo[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [promptType, setPromptType] = useState('')
  const [status, setStatus] = useState('')
  const [categories, setCategories] = useState<PromptCategory[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<PromptInfo | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listPrompt({
        title: title || undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        promptType: promptType || undefined,
        status: status || undefined,
        pageNum,
        pageSize: pageSize,
      })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, title, categoryId, promptType, status])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    listPromptCategory()
      .then(setCategories)
      .catch(() => {})
  }, [])

  function openAdd() {
    setEdit({
      title: '',
      content: '',
      promptType: 'text',
      source: 'original',
      isPublic: '0',
      status: '0',
      sort: 0,
      images: [],
      links: [],
    })
  }

  /** 详情含图片/链接，供编辑回显 */
  async function openEdit(row: PromptInfo) {
    if (!row.id) return
    try {
      const detail = await getPrompt(row.id)
      setEdit({ ...detail, images: detail.images ?? [], links: detail.links ?? [] })
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updatePrompt(edit)
      else await addPrompt(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: PromptInfo) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除提示词',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.title}</span>」？关联的图片与链接将一并删除。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deletePrompt([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell
      title="提示词"
      description="提示词库：分类归属 + 图片/链接资料"
      actions={
        <Button size="sm" onClick={openAdd}>
          ＋ 新增提示词
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-[180px]"
            placeholder="标题/描述"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select
            className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value)
              setPageNum(1)
            }}
          >
            <option value="">全部分类</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
            value={promptType}
            onChange={(e) => {
              setPromptType(e.target.value)
              setPageNum(1)
            }}
          >
            <option value="">全部类型</option>
            {Object.entries(typeText).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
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
              setTitle('')
              setCategoryId('')
              setPromptType('')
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
                <th className="p-2 text-left">分类</th>
                <th className="p-2 text-left">类型</th>
                <th className="p-2 text-left">来源</th>
                <th className="p-2 text-left">公开</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">使用</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-2">{p.id}</td>
                  <td className="max-w-[220px] truncate p-2">
                    <span className="font-medium">{p.title}</span>
                    {p.description && (
                      <span className="ms-2 text-xs text-muted-foreground">{p.description}</span>
                    )}
                  </td>
                  <td className="p-2 text-xs">{p.categoryName || '—'}</td>
                  <td className="p-2 text-xs">{typeText[p.promptType ?? 'text'] ?? p.promptType}</td>
                  <td className="p-2 text-xs">{sourceText[p.source ?? 'original'] ?? p.source}</td>
                  <td className="p-2 text-xs">{p.isPublic === '1' ? '公开' : '私有'}</td>
                  <td className="p-2">
                    <span
                      className={
                        p.status === '0'
                          ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                          : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                      }
                    >
                      {p.status === '0' ? '正常' : '停用'}
                    </span>
                  </td>
                  <td className="p-2 tabular-nums">{p.usageCount ?? 0}</td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => openEdit(p)}>
                      编辑
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(p)}
                    >
                      删
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无提示词'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <ListPagination
          total={total}
          pageNum={pageNum}
          pageSize={pageSize}
          onPageNum={setPageNum}
          onPageSize={setPageSize}
        />

        {edit && (
          <PromptDialog
            edit={edit}
            setEdit={setEdit}
            busy={busy}
            onSave={save}
            categories={categories}
            typeText={typeText}
            sourceText={sourceText}
          />
        )}
      </div>
      {confirmDialog}
    </PageShell>
  )
}

function PromptDialog({
  edit,
  setEdit,
  busy,
  onSave,
  categories,
  typeText,
  sourceText,
}: {
  edit: PromptInfo
  setEdit: (p: PromptInfo | null) => void
  busy: boolean
  onSave: () => void
  categories: PromptCategory[]
  typeText: Record<string, string>
  sourceText: Record<string, string>
}) {
  const input =
    'h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm'
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => setEdit(null)}
    >
      <div
        className="max-h-[92dvh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold">{edit.id ? '编辑提示词' : '新增提示词'}</h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">标题</label>
            <Input
              placeholder="提示词标题"
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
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
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            提示词内容 <span className="text-destructive">*</span>
          </label>
          <textarea
            className="min-h-[120px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
            placeholder="正文提示词，变量可用 {'{{'} 占位"
            value={edit.content}
            onChange={(e) => setEdit({ ...edit, content: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">反向提示词（可选）</label>
          <textarea
            className="min-h-[60px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
            value={edit.negativeContent || ''}
            onChange={(e) => setEdit({ ...edit, negativeContent: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">分类</label>
            <select
              className={input}
              value={edit.categoryId ?? ''}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  categoryId: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            >
              <option value="">未分类</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">类型</label>
            <select
              className={input}
              value={edit.promptType || 'text'}
              onChange={(e) => setEdit({ ...edit, promptType: e.target.value })}
            >
              {Object.entries(typeText).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">来源</label>
            <select
              className={input}
              value={edit.source || 'original'}
              onChange={(e) => setEdit({ ...edit, source: e.target.value })}
            >
              {Object.entries(sourceText).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">公开性 / 状态</label>
            <div className="flex gap-2">
              <select
                className={input}
                value={edit.isPublic || '0'}
                onChange={(e) => setEdit({ ...edit, isPublic: e.target.value })}
              >
                <option value="0">私有</option>
                <option value="1">公开</option>
              </select>
              <select
                className={input}
                value={edit.status || '0'}
                onChange={(e) => setEdit({ ...edit, status: e.target.value })}
              >
                <option value="0">正常</option>
                <option value="1">停用</option>
              </select>
            </div>
          </div>
        </div>

        <LinksEditor
          links={edit.links ?? []}
          onChange={(links: PromptLink[]) => setEdit({ ...edit, links })}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setEdit(null)}>
            取消
          </Button>
          <Button disabled={busy} onClick={onSave}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

function LinksEditor({
  links,
  onChange,
}: {
  links: PromptLink[]
  onChange: (links: PromptLink[]) => void
}) {
  function update(i: number, patch: Partial<PromptLink>) {
    onChange(links.map((l, idx) => (idx === i ? { ...l, ...patch } : l)))
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-muted-foreground">关联链接</label>
        <Button
          size="xs"
          variant="outline"
          onClick={() => onChange([...links, { title: '', url: '', description: '' }])}
        >
          ＋ 加链接
        </Button>
      </div>
      {links.length === 0 && (
        <p className="text-xs text-muted-foreground">暂无链接</p>
      )}
      {links.map((l, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input
            className="w-36"
            placeholder="标题"
            value={l.title}
            onChange={(e) => update(i, { title: e.target.value })}
          />
          <Input
            className="min-w-[220px] flex-1"
            placeholder="https://…"
            value={l.url}
            onChange={(e) => update(i, { url: e.target.value })}
          />
          <Button
            size="xs"
            variant="ghost"
            className="text-destructive"
            onClick={() => onChange(links.filter((_, idx) => idx !== i))}
          >
            删
          </Button>
        </div>
      ))}
    </div>
  )
}
