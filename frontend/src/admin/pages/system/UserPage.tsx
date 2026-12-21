import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addUser,
  changeUserStatus,
  deleteUser,
  listUser,
  resetUserPwd,
  updateUser,
  type UserVo,
} from '../../api/system'

export default function UserPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<UserVo[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [pageSize] = useState(10)
  const [userName, setUserName] = useState('')
  const [status, setStatus] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const [edit, setEdit] = useState<null | { mode: 'add' } | { mode: 'edit'; u: UserVo }>(null)
  const [form, setForm] = useState({
    userName: '',
    nickName: '',
    phonenumber: '',
    password: '',
    status: '0',
    remark: '',
  })

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const data = await listUser({ pageNum, pageSize, userName, status })
      setRows(data.rows)
      setTotal(data.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, pageSize, userName, status])

  useEffect(() => {
    load()
  }, [load])

  function openAdd() {
    setForm({
      userName: '',
      nickName: '',
      phonenumber: '',
      password: '',
      status: '0',
      remark: '',
    })
    setEdit({ mode: 'add' })
  }

  function openEdit(u: UserVo) {
    setForm({
      userName: u.userName,
      nickName: u.nickName,
      phonenumber: u.phonenumber || '',
      password: '',
      status: u.status,
      remark: u.remark || '',
    })
    setEdit({ mode: 'edit', u })
  }

  async function save() {
    setBusy(true)
    setMsg('')
    try {
      if (edit?.mode === 'add') {
        await addUser({
          userName: form.userName,
          nickName: form.nickName,
          phonenumber: form.phonenumber,
          password: form.password || undefined,
          status: form.status,
          remark: form.remark,
        })
        setMsg(
          form.password
            ? '已新增用户'
            : `已新增用户；初始密码为手机号后 6 位（${form.phonenumber.slice(-6)}）`
        )
      } else if (edit?.mode === 'edit') {
        await updateUser({
          userId: edit.u.userId,
          nickName: form.nickName,
          phonenumber: form.phonenumber,
          status: form.status,
          remark: form.remark,
        })
        setMsg('已保存')
      }
      setEdit(null)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onResetPwd(u: UserVo) {
    const phone = (u.phonenumber || '').trim()
    const ok = await confirm({
      title: '重置密码',
      description: phone ? (
        <>
          将把用户 <span className="font-medium text-foreground">{u.userName}</span> 的密码重置为手机号{' '}
          <span className="font-medium text-foreground">{phone}</span> 的后 6 位
          （即 <code className="rounded bg-muted px-1 text-xs">{phone.slice(-6)}</code>）。
        </>
      ) : (
        <>用户未绑定手机号，无法按手机号后 6 位重置。请先编辑完善手机号。</>
      ),
      confirmText: phone ? '重置' : '知道了',
      destructive: !!phone,
    })
    if (!ok || !phone) return
    setBusy(true)
    setErr('')
    try {
      const res = await resetUserPwd(u.userId)
      setMsg(`密码已重置为手机号后 6 位：${res.newPassword}`)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(u: UserVo) {
    const ok = await confirm({
      title: '删除用户',
      description: (
        <>
          确定删除用户 <span className="font-medium text-foreground">{u.userName}</span>
          ？此操作不可恢复。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteUser([u.userId])
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function toggleStatus(u: UserVo) {
    const next = u.status === '0' ? '1' : '0'
    try {
      await changeUserStatus(u.userId, next)
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <PageShell
      title="用户管理"
      description="支持手机号登录；重置密码 = 手机号后 6 位"
      actions={
        <Button size="sm" onClick={openAdd}>
          新增用户
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-[200px]"
            placeholder="用户名 / 昵称 / 手机号"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
          <select
            className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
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
              setUserName('')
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
                <th className="p-2 text-left">用户名</th>
                <th className="p-2 text-left">昵称</th>
                <th className="p-2 text-left">手机号</th>
                <th className="p-2 text-left">状态</th>
                <th className="p-2 text-left">备注</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.userId} className="border-t border-border">
                  <td className="p-2">{u.userId}</td>
                  <td className="p-2 font-medium">{u.userName}</td>
                  <td className="p-2">{u.nickName}</td>
                  <td className="p-2 font-mono text-xs">{u.phonenumber || '—'}</td>
                  <td className="p-2">
                    <button
                      type="button"
                      className="text-xs underline"
                      onClick={() => toggleStatus(u)}
                    >
                      {u.status === '0' ? '正常' : '停用'}
                    </button>
                  </td>
                  <td className="max-w-[140px] truncate p-2 text-muted-foreground">
                    {u.remark || '—'}
                  </td>
                  <td className="space-x-2 whitespace-nowrap p-2">
                    <Button size="xs" variant="outline" onClick={() => openEdit(u)}>
                      编辑
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => onResetPwd(u)}>
                      重置密码
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => onDelete(u)}
                    >
                      删除
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    {busy ? '加载中…' : '暂无数据'}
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
              className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">
                {edit.mode === 'add' ? '新增用户' : '编辑用户'}
              </h3>

              {edit.mode === 'add' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">用户名</label>
                  <Input
                    placeholder="2-30 位字母/数字/_/-"
                    value={form.userName}
                    onChange={(e) => setForm({ ...form, userName: e.target.value })}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">昵称</label>
                <Input
                  placeholder="显示名称"
                  value={form.nickName}
                  onChange={(e) => setForm({ ...form, nickName: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  手机号
                  <span className="ms-1 font-normal text-muted-foreground/80">
                    （11 位，可用于登录）
                  </span>
                </label>
                <Input
                  placeholder="1xxxxxxxxxx"
                  inputMode="numeric"
                  maxLength={11}
                  value={form.phonenumber}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      phonenumber: e.target.value.replace(/\D/g, '').slice(0, 11),
                    })
                  }
                />
              </div>

              {edit.mode === 'add' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    初始密码
                    <span className="ms-1 font-normal text-muted-foreground/80">
                      （可留空 = 手机号后 6 位）
                    </span>
                  </label>
                  <Input
                    type="password"
                    placeholder="至少 6 位，可留空"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">状态</label>
                <select
                  className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="0">正常</option>
                  <option value="1">停用</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  备注
                  <span className="ms-1 font-normal text-muted-foreground/80">
                    （含 admin 视为管理员）
                  </span>
                </label>
                <Input
                  placeholder="可选"
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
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
