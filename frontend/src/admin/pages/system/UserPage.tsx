import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import {
  addUser, changeUserStatus, deleteUser, listUser, resetUserPwd, updateUser,
  type UserVo,
} from '../../api/system';

export default function UserPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<UserVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize] = useState(10);
  const [userName, setUserName] = useState('');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [edit, setEdit] = useState<null | { mode: 'add' } | { mode: 'edit'; u: UserVo } | { mode: 'pwd'; u: UserVo }>(null);
  const [form, setForm] = useState({ userName: '', nickName: '', password: '', status: '0', remark: '' });

  const load = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const data = await listUser({ pageNum, pageSize, userName, status });
      setRows(data.rows);
      setTotal(data.total);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }, [pageNum, pageSize, userName, status]);

  useEffect(() => { load(); }, [load]);

  function openAdd() {
    setForm({ userName: '', nickName: '', password: '', status: '0', remark: '' });
    setEdit({ mode: 'add' });
  }

  function openEdit(u: UserVo) {
    setForm({ userName: u.userName, nickName: u.nickName, password: '', status: u.status, remark: u.remark || '' });
    setEdit({ mode: 'edit', u });
  }

  function openPwd(u: UserVo) {
    setForm({ userName: u.userName, nickName: u.nickName, password: '', status: u.status, remark: '' });
    setEdit({ mode: 'pwd', u });
  }

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      if (edit?.mode === 'add') {
        await addUser(form);
        setMsg('已新增用户');
      } else if (edit?.mode === 'edit') {
        await updateUser({ userId: edit.u.userId, nickName: form.nickName, status: form.status, remark: form.remark });
        setMsg('已保存');
      } else if (edit?.mode === 'pwd') {
        await resetUserPwd(edit.u.userId, form.password);
        setMsg('密码已重置');
      }
      setEdit(null);
      await load();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(u: UserVo) {
    const ok = await confirm({
      title: '删除用户',
      description: <>确定删除用户 <span className="font-medium text-foreground">{u.userName}</span>？此操作不可恢复。</>,
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteUser([u.userId]);
      setMsg('已删除');
      load();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  }

  async function toggleStatus(u: UserVo) {
    const next = u.status === '0' ? '1' : '0';
    try {
      await changeUserStatus(u.userId, next);
      load();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <PageShell
      title="用户管理"
      description="管理系统登录用户（同步场景 users 表）"
      actions={<Button size="sm" onClick={openAdd}>新增用户</Button>}
    >
      <div className="space-y-4">

      <div className="flex flex-wrap gap-2 items-center">
        <Input className="max-w-[160px]" placeholder="用户名" value={userName}
               onChange={(e) => setUserName(e.target.value)} />
        <select
          className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">全部状态</option>
          <option value="0">正常</option>
          <option value="1">停用</option>
        </select>
        <Button size="sm" variant="outline" onClick={() => { setPageNum(1); load(); }} disabled={busy}>搜索</Button>
        <Button size="sm" variant="ghost" onClick={() => { setUserName(''); setStatus(''); setPageNum(1); }}>重置</Button>
      </div>

      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      <div className="border border-border rounded-xl overflow-hidden bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground text-xs">
            <tr>
              <th className="text-left p-2">ID</th>
              <th className="text-left p-2">用户名</th>
              <th className="text-left p-2">昵称</th>
              <th className="text-left p-2">状态</th>
              <th className="text-left p-2">备注</th>
              <th className="text-left p-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.userId} className="border-t border-border">
                <td className="p-2">{u.userId}</td>
                <td className="p-2 font-medium">{u.userName}</td>
                <td className="p-2">{u.nickName}</td>
                <td className="p-2">
                  <button type="button" className="text-xs underline" onClick={() => toggleStatus(u)}>
                    {u.status === '0' ? '正常' : '停用'}
                  </button>
                </td>
                <td className="p-2 text-muted-foreground max-w-[160px] truncate">{u.remark || '—'}</td>
                <td className="p-2 space-x-2 whitespace-nowrap">
                  <Button size="xs" variant="outline" onClick={() => openEdit(u)}>编辑</Button>
                  <Button size="xs" variant="outline" onClick={() => openPwd(u)}>重置密码</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={() => onDelete(u)}>删除</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">{busy ? '加载中…' : '暂无数据'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span>共 {total} 条 · 第 {pageNum}/{pages} 页</span>
        <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>上一页</Button>
        <Button size="xs" variant="outline" disabled={pageNum >= pages} onClick={() => setPageNum((p) => p + 1)}>下一页</Button>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">
              {edit.mode === 'add' ? '新增用户' : edit.mode === 'edit' ? '编辑用户' : '重置密码'}
            </h3>
            {edit.mode === 'add' && (
              <Input placeholder="用户名" value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} />
            )}
            {edit.mode !== 'pwd' && (
              <Input placeholder="昵称" value={form.nickName} onChange={(e) => setForm({ ...form, nickName: e.target.value })} />
            )}
            {(edit.mode === 'add' || edit.mode === 'pwd') && (
              <Input type="password" placeholder="密码（至少 6 位）" value={form.password}
                     onChange={(e) => setForm({ ...form, password: e.target.value })} />
            )}
            {edit.mode !== 'pwd' && (
              <>
                <select
                  className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="0">正常</option>
                  <option value="1">停用</option>
                </select>
                <Input placeholder="备注（含 admin 视为管理员身份标记）" value={form.remark}
                       onChange={(e) => setForm({ ...form, remark: e.target.value })} />
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEdit(null)}>取消</Button>
              <Button disabled={busy} onClick={save}>保存</Button>
            </div>
          </div>
        </div>
      )}
    </div>
    {confirmDialog}
    </PageShell>
  );
}