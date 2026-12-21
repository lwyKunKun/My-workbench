import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addGithubRepo,
  deleteGithubRepo,
  listGithubRepo,
  updateGithubRepo,
  type GitHubRepo,
} from '../../api/m4'

const PAGE_SIZE = 10

/** GitHub 项目库（对齐 personal-work github/repo；KB 同步列已建、索引动作后续接入） */
export default function GitHubRepoPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<GitHubRepo[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<GitHubRepo | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listGithubRepo({ keyword: keyword || undefined, pageNum, pageSize: PAGE_SIZE })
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

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      if (edit.id) await updateGithubRepo(edit)
      else await addGithubRepo(edit)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: GitHubRepo) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除项目',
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
      await deleteGithubRepo([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="GitHub 项目管理"
      description="收藏的仓库与 README 资料；KB 同步索引后续接入知识库管线"
      actions={
        <Button
          size="sm"
          onClick={() =>
            setEdit({
              repoUrl: '',
              title: '',
              owner: '',
              repoName: '',
              description: '',
              language: '',
              stars: 0,
              tags: '',
              readmeContent: '',
              syncRag: '0',
              sortOrder: 0,
            })
          }
        >
          ＋ 新增项目
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Input
            className="max-w-[220px]"
            placeholder="标题/描述/标签"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={load} disabled={busy}>
            搜索
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setKeyword('')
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
                <th className="p-2 text-left">仓库</th>
                <th className="p-2 text-left">语言</th>
                <th className="p-2 text-left">Stars</th>
                <th className="p-2 text-left">标签</th>
                <th className="p-2 text-left">KB 同步</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id} className="border-t border-border">
                  <td className="p-2">{g.id}</td>
                  <td className="max-w-[200px] truncate p-2">
                    <span className="font-medium">{g.title}</span>
                    {g.description && (
                      <span className="ms-2 text-xs text-muted-foreground">{g.description}</span>
                    )}
                  </td>
                  <td className="max-w-[200px] truncate p-2 font-mono text-xs">
                    <a href={g.repoUrl} target="_blank" rel="noreferrer" className="hover:underline">
                      {g.repoUrl.replace('https://github.com/', '')}
                    </a>
                  </td>
                  <td className="p-2 text-xs">{g.language || '—'}</td>
                  <td className="p-2 tabular-nums">{g.stars ?? 0}</td>
                  <td className="max-w-[140px] truncate p-2 text-xs text-muted-foreground">
                    {g.tags || '—'}
                  </td>
                  <td className="p-2 text-xs">
                    {g.syncRag === '1' ? (
                      <span className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 text-sky-700 dark:text-sky-400">
                        待接入
                      </span>
                    ) : (
                      <span className="text-muted-foreground">不同步</span>
                    )}
                  </td>
                  <td className="space-x-1 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => setEdit({ ...g })}>
                      编辑
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(g)}
                    >
                      删
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无项目'}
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
              className="max-h-[92dvh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑项目' : '新增项目'}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    标题 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={edit.title}
                    onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    仓库地址 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="https://github.com/…"
                    value={edit.repoUrl}
                    onChange={(e) => setEdit({ ...edit, repoUrl: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Owner</label>
                  <Input
                    value={edit.owner ?? ''}
                    onChange={(e) => setEdit({ ...edit, owner: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Repo</label>
                  <Input
                    value={edit.repoName ?? ''}
                    onChange={(e) => setEdit({ ...edit, repoName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">语言</label>
                  <Input
                    value={edit.language ?? ''}
                    onChange={(e) => setEdit({ ...edit, language: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Stars</label>
                  <Input
                    type="number"
                    value={edit.stars ?? 0}
                    onChange={(e) => setEdit({ ...edit, stars: Number(e.target.value) })}
                  />
                </div>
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
                  <label className="text-xs font-medium text-muted-foreground">标签（逗号分隔）</label>
                  <Input
                    value={edit.tags ?? ''}
                    onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">KB 同步</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={edit.syncRag ?? '0'}
                    onChange={(e) => setEdit({ ...edit, syncRag: e.target.value })}
                  >
                    <option value="0">不同步</option>
                    <option value="1">同步（待接入）</option>
                  </select>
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
                  README（Markdown，可粘贴，KB 同步时使用）
                </label>
                <textarea
                  className="min-h-[140px] w-full rounded-xl border border-input bg-muted p-3 font-mono text-xs"
                  value={edit.readmeContent ?? ''}
                  onChange={(e) => setEdit({ ...edit, readmeContent: e.target.value })}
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
