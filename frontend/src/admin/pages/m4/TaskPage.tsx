import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addTask,
  changeTaskStatus,
  deleteTask,
  listTask,
  listTaskReminder,
  markRemindersRead,
  unreadReminderCount,
  updateTask,
  type Task,
  type TaskReminder,
} from '../../api/m4'

const PAGE_SIZE = 10
const PRIORITY: Record<string, { text: string; cls: string }> = {
  '0': { text: '高', cls: 'border-destructive/20 bg-destructive/10 text-destructive' },
  '1': { text: '中', cls: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  '2': { text: '低', cls: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' },
}

function fmtTime(v?: string | null) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN', { hour12: false })
}

/** 任务管理：待办 CRUD + 到期提醒列表（提醒经站内信 WebSocket 推送） */
export default function TaskPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [tab, setTab] = useState<'task' | 'reminder'>('task')
  const [rows, setRows] = useState<Task[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [keyword, setKeyword] = useState('')
  const [reminders, setReminders] = useState<TaskReminder[]>([])
  const [unread, setUnread] = useState(0)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Partial<Task> | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listTask({
        status: status || undefined,
        priority: priority || undefined,
        keyword: keyword || undefined,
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
  }, [pageNum, status, priority, keyword])

  const loadReminders = useCallback(async () => {
    try {
      setReminders(await listTaskReminder())
      setUnread(await unreadReminderCount())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (tab === 'reminder') loadReminders()
  }, [tab, loadReminders])

  async function save() {
    if (!edit) return
    setBusy(true)
    setErr('')
    try {
      const payload = {
        ...edit,
        dueTime: edit.dueTime ? new Date(edit.dueTime).toISOString() : undefined,
        remindTime: edit.remindTime ? new Date(edit.remindTime).toISOString() : undefined,
      }
      if (edit.id) await updateTask(payload)
      else await addTask(payload)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onToggle(row: Task) {
    if (!row.id) return
    try {
      await changeTaskStatus(row.id, row.status === '0' ? '1' : '0')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDelete(row: Task) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除任务',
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
      await deleteTask([row.id])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const input = 'h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm'

  return (
    <PageShell
      title="任务管理"
      description="待办按人归户；到期提醒经站内信 WebSocket 推送到铃铛"
      actions={
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'task' ? 'default' : 'outline'}
            onClick={() => setTab('task')}
          >
            待办
          </Button>
          <Button
            size="sm"
            variant={tab === 'reminder' ? 'default' : 'outline'}
            onClick={() => setTab('reminder')}
          >
            提醒记录{unread > 0 ? `（未读 ${unread}）` : ''}
          </Button>
          {tab === 'task' && (
            <Button
              size="sm"
              onClick={() =>
                setEdit({
                  title: '',
                  content: '',
                  status: '0',
                  priority: '1',
                  tags: '',
                })
              }
            >
              ＋ 新增任务
            </Button>
          )}
          {tab === 'reminder' && unread > 0 && (
            <Button size="sm" variant="outline" onClick={() => markRemindersRead({ all: true }).then(loadReminders)}>
              全部已读
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {tab === 'task' ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="max-w-[200px]"
                placeholder="标题/标签"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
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
                <option value="0">未完成</option>
                <option value="1">已完成</option>
              </select>
              <select
                className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value)
                  setPageNum(1)
                }}
              >
                <option value="">全部优先级</option>
                <option value="0">高</option>
                <option value="1">中</option>
                <option value="2">低</option>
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
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">状态</th>
                    <th className="p-2 text-left">标题</th>
                    <th className="p-2 text-left">优先级</th>
                    <th className="p-2 text-left">到期</th>
                    <th className="p-2 text-left">提醒</th>
                    <th className="p-2 text-left">标签</th>
                    <th className="p-2 text-left">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const p = PRIORITY[t.priority ?? '1'] ?? PRIORITY['1']
                    return (
                      <tr key={t.id} className="border-t border-border">
                        <td className="p-2">
                          <button
                            type="button"
                            className={
                              t.status === '1'
                                ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                                : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                            }
                            onClick={() => onToggle(t)}
                          >
                            {t.status === '1' ? '已完成' : '未完成'}
                          </button>
                        </td>
                        <td className="max-w-[240px] truncate p-2">
                          <span className={t.status === '1' ? 'text-muted-foreground line-through' : 'font-medium'}>
                            {t.title}
                          </span>
                        </td>
                        <td className="p-2">
                          <span className={`rounded border px-1.5 py-0.5 text-xs ${p.cls}`}>{p.text}</span>
                        </td>
                        <td className="p-2 text-xs tabular-nums">{fmtTime(t.dueTime)}</td>
                        <td className="p-2 text-xs tabular-nums">
                          {fmtTime(t.remindTime)}
                          {t.remindSent === '1' && (
                            <span className="ms-1 text-muted-foreground">（已推）</span>
                          )}
                        </td>
                        <td className="max-w-[140px] truncate p-2 text-xs text-muted-foreground">
                          {t.tags || '—'}
                        </td>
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
                    )
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-muted-foreground">
                        {busy ? '加载中…' : '暂无任务'}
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
          </>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="p-2 text-left">提醒</th>
                  <th className="p-2 text-left">内容</th>
                  <th className="p-2 text-left">时间</th>
                  <th className="p-2 text-left">状态</th>
                </tr>
              </thead>
              <tbody>
                {reminders.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="p-2 font-medium">{r.title}</td>
                    <td className="p-2 text-xs text-muted-foreground">{r.content || '—'}</td>
                    <td className="p-2 text-xs tabular-nums">{fmtTime(r.createTime)}</td>
                    <td className="p-2 text-xs">{r.readFlag === '1' ? '已读' : '未读'}</td>
                  </tr>
                ))}
                {reminders.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-muted-foreground">
                      暂无提醒
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑任务' : '新增任务'}</h3>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  标题 <span className="text-destructive">*</span>
                </label>
                <Input
                  value={edit.title ?? ''}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">备注（Markdown）</label>
                <textarea
                  className="min-h-[80px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
                  value={edit.content ?? ''}
                  onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">到期时间</label>
                  <Input
                    type="datetime-local"
                    className={input}
                    value={edit.dueTime ? edit.dueTime.slice(0, 16) : ''}
                    onChange={(e) => setEdit({ ...edit, dueTime: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    提醒时间
                    <span className="ms-1 font-normal text-muted-foreground/80">（到期推送铃铛）</span>
                  </label>
                  <Input
                    type="datetime-local"
                    className={input}
                    value={edit.remindTime ? edit.remindTime.slice(0, 16) : ''}
                    onChange={(e) => setEdit({ ...edit, remindTime: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">优先级</label>
                  <select
                    className={input}
                    value={edit.priority ?? '1'}
                    onChange={(e) => setEdit({ ...edit, priority: e.target.value })}
                  >
                    <option value="0">高</option>
                    <option value="1">中</option>
                    <option value="2">低</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">标签（逗号分隔）</label>
                  <Input
                    value={edit.tags ?? ''}
                    onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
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
