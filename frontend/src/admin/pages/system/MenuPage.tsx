import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  addMenu, deleteMenu, listMenu, updateMenu,
  type SysMenu,
} from '../../api/system';

const TYPE_LABEL: Record<string, string> = { M: '目录', C: '菜单', F: '按钮' };

function buildTree(flat: SysMenu[]): SysMenu[] {
  const map = new Map<number, SysMenu>();
  flat.forEach((m) => map.set(m.menuId!, { ...m, children: [] }));
  const roots: SysMenu[] = [];
  map.forEach((m) => {
    const pid = m.parentId ?? 0;
    if (!pid || !map.has(pid)) roots.push(m);
    else map.get(pid)!.children!.push(m);
  });
  return roots;
}

function flattenVisible(nodes: SysMenu[], depth = 0, open: Set<number>): (SysMenu & { depth: number })[] {
  const out: (SysMenu & { depth: number })[] = [];
  for (const n of nodes) {
    out.push({ ...n, depth });
    if (n.menuId && open.has(n.menuId) && n.children?.length) {
      out.push(...flattenVisible(n.children, depth + 1, open));
    }
  }
  return out;
}

export default function MenuPage() {
  const [flat, setFlat] = useState<SysMenu[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [menuName, setMenuName] = useState('');
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [edit, setEdit] = useState<null | { mode: 'add' | 'edit'; parentId?: number; row?: SysMenu }>(null);
  const [form, setForm] = useState<SysMenu>({
    menuName: '', parentId: 0, orderNum: 0, path: '', component: '',
    menuType: 'C', visible: '0', status: '0', perms: '', icon: '#',
  });

  const load = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const list = await listMenu({ menuName: menuName || undefined });
      setFlat(list);
      // 默认展开顶级
      const tops = new Set<number>();
      list.filter((m) => !m.parentId || m.parentId === 0).forEach((m) => m.menuId && tops.add(m.menuId));
      setOpen((prev) => (prev.size ? prev : tops));
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }, [menuName]);

  useEffect(() => { load(); }, [load]);

  const tree = useMemo(() => buildTree(flat), [flat]);
  const rows = useMemo(() => flattenVisible(tree, 0, open), [tree, open]);

  function toggle(id?: number) {
    if (!id) return;
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function openAdd(parentId = 0) {
    setForm({
      menuName: '', parentId, orderNum: 0, path: '', component: '',
      menuType: parentId === 0 ? 'M' : 'C', visible: '0', status: '0', perms: '', icon: '#',
    });
    setEdit({ mode: 'add', parentId });
  }

  function openEdit(row: SysMenu) {
    setForm({ ...row });
    setEdit({ mode: 'edit', row });
  }

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      if (edit?.mode === 'add') await addMenu(form);
      else await updateMenu(form);
      setEdit(null);
      setMsg('已保存');
      await load();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(row: SysMenu) {
    if (!row.menuId) return;
    if (!confirm(`删除菜单「${row.menuName}」？`)) return;
    try {
      await deleteMenu(row.menuId);
      setMsg('已删除');
      load();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-[Georgia,serif]">菜单管理</h2>
          <p className="text-xs text-muted-foreground">sys_menu · M 目录 / C 菜单 / F 按钮</p>
        </div>
        <Button size="sm" onClick={() => openAdd(0)}>＋ 顶级目录</Button>
      </div>

      <div className="flex gap-2 items-center">
        <Input className="max-w-[200px]" placeholder="菜单名称" value={menuName}
               onChange={(e) => setMenuName(e.target.value)} />
        <Button size="sm" variant="outline" onClick={load} disabled={busy}>搜索</Button>
      </div>

      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      <div className="border border-border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-muted text-muted-foreground text-xs">
            <tr>
              <th className="text-left p-2">名称</th>
              <th className="text-left p-2">类型</th>
              <th className="text-left p-2">排序</th>
              <th className="text-left p-2">路径</th>
              <th className="text-left p-2">组件</th>
              <th className="text-left p-2">权限</th>
              <th className="text-left p-2">可见</th>
              <th className="text-left p-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.menuId} className="border-t border-border">
                <td className="p-2">
                  <button type="button" className="text-left" style={{ paddingLeft: r.depth * 16 }}
                          onClick={() => toggle(r.menuId)}>
                    {(r.children && r.children.length > 0) ? (open.has(r.menuId!) ? '▾ ' : '▸ ') : '· '}
                    {r.menuName}
                  </button>
                </td>
                <td className="p-2 text-xs">{TYPE_LABEL[r.menuType] || r.menuType}</td>
                <td className="p-2">{r.orderNum ?? 0}</td>
                <td className="p-2 font-mono text-xs">{r.path || '—'}</td>
                <td className="p-2 font-mono text-xs max-w-[140px] truncate">{r.component || '—'}</td>
                <td className="p-2 font-mono text-xs max-w-[120px] truncate">{r.perms || '—'}</td>
                <td className="p-2 text-xs">{r.visible === '0' ? '显示' : '隐藏'}</td>
                <td className="p-2 space-x-1 whitespace-nowrap">
                  <Button size="xs" variant="outline" onClick={() => openAdd(r.menuId)}>加子级</Button>
                  <Button size="xs" variant="outline" onClick={() => openEdit(r)}>编辑</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={() => onDelete(r)}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">{busy ? '加载中…' : '暂无菜单'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 space-y-3 max-h-[90dvh] overflow-y-auto"
               onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">{edit.mode === 'add' ? '新增菜单' : '编辑菜单'}</h3>
            <Input placeholder="菜单名称" value={form.menuName}
                   onChange={(e) => setForm({ ...form, menuName: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                      value={form.menuType}
                      onChange={(e) => setForm({ ...form, menuType: e.target.value })}>
                <option value="M">目录 M</option>
                <option value="C">菜单 C</option>
                <option value="F">按钮 F</option>
              </select>
              <Input type="number" placeholder="排序" value={form.orderNum ?? 0}
                     onChange={(e) => setForm({ ...form, orderNum: Number(e.target.value) })} />
            </div>
            <Input type="number" placeholder="父菜单 ID（0=顶级）" value={form.parentId ?? 0}
                   onChange={(e) => setForm({ ...form, parentId: Number(e.target.value) })} />
            <Input placeholder="路由 path" value={form.path || ''}
                   onChange={(e) => setForm({ ...form, path: e.target.value })} />
            <Input placeholder="组件 component（如 system/user/index）" value={form.component || ''}
                   onChange={(e) => setForm({ ...form, component: e.target.value })} />
            <Input placeholder="权限 perms" value={form.perms || ''}
                   onChange={(e) => setForm({ ...form, perms: e.target.value })} />
            <Input placeholder="图标 icon" value={form.icon || ''}
                   onChange={(e) => setForm({ ...form, icon: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                      value={form.visible || '0'}
                      onChange={(e) => setForm({ ...form, visible: e.target.value })}>
                <option value="0">显示</option>
                <option value="1">隐藏</option>
              </select>
              <select className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                      value={form.status || '0'}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="0">正常</option>
                <option value="1">停用</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEdit(null)}>取消</Button>
              <Button disabled={busy} onClick={save}>保存</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
