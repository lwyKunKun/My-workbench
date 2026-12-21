import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  adminGetInfo, adminGetRouters, getAdminToken, setAdminToken,
  type RouterVo,
} from '../api/client';

type Leaf = { title: string; to: string };
type Group = { title: string; children: Leaf[] };

function joinPath(parent: string, child: string): string {
  if (!child) return parent;
  if (child.startsWith('/')) {
    return child.startsWith('/admin') ? child : `/admin${child}`.replace(/\/+/g, '/');
  }
  const base = parent.endsWith('/') ? parent.slice(0, -1) : parent;
  return `${base}/${child}`.replace(/\/+/g, '/');
}

/** 把 getRouters 树压成「顶级分组 → 叶子链接」，支持三级（监控/日志/操作日志）。 */
function flattenMenus(routers: RouterVo[]): Group[] {
  const groups: Group[] = [];

  function collectLeaves(nodes: RouterVo[], parentPath: string, into: Leaf[]) {
    for (const n of nodes) {
      if (n.hidden) continue;
      const title = n.meta?.title || n.name || n.path;
      const path = joinPath(parentPath, n.path || '');
      if (n.children && n.children.length > 0) {
        collectLeaves(n.children, path, into);
      } else {
        // 有些目录被包成 frame：path 已是完整叶子
        into.push({ title, to: path.startsWith('/admin') ? path : joinPath('/admin', path) });
      }
    }
  }

  for (const r of routers) {
    if (r.hidden) continue;
    const title = r.meta?.title || r.name || r.path;
    const base = joinPath('/admin', r.path || '');
    const leaves: Leaf[] = [];
    if (r.children && r.children.length > 0) {
      collectLeaves(r.children, base, leaves);
    } else {
      leaves.push({ title, to: base });
    }
    // 去重
    const seen = new Set<string>();
    const uniq = leaves.filter((l) => {
      if (seen.has(l.to)) return false;
      seen.add(l.to);
      return true;
    });
    groups.push({ title, children: uniq });
  }
  return groups;
}

export default function AdminLayout() {
  const nav = useNavigate();
  const loc = useLocation();
  const [user, setUser] = useState<string>('');
  const [routers, setRouters] = useState<RouterVo[]>([]);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!getAdminToken()) {
      nav('/admin/login', { replace: true });
      return;
    }
    Promise.all([adminGetInfo(), adminGetRouters()])
      .then(([info, rts]) => {
        setUser(info.user.nickname || info.user.username);
        setRouters(rts);
        const o: Record<string, boolean> = {};
        rts.forEach((r) => { o[r.meta?.title || r.path] = true; });
        setOpen(o);
      })
      .catch((e) => setErr(String(e)));
  }, [nav]);

  const menu = useMemo(() => flattenMenus(routers), [routers]);

  function logout() {
    const token = getAdminToken();
    fetch('/logout', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => {});
    setAdminToken(null);
    nav('/admin/login', { replace: true });
  }

  return (
    <div className="min-h-dvh flex bg-background text-foreground">
      <aside className="w-56 shrink-0 border-r border-border bg-card flex flex-col overflow-y-auto">
        <div className="p-3 text-sm font-[Georgia,serif] border-b border-border">工作台 Admin</div>
        <nav className="flex-1 p-2 text-xs flex flex-col gap-1">
          {menu.map((m) => (
            <div key={m.title}>
              <button
                type="button"
                className="w-full text-left px-2 py-1.5 rounded-md text-muted-foreground hover:bg-accent"
                onClick={() => setOpen((s) => ({ ...s, [m.title]: !s[m.title] }))}
              >
                {(open[m.title] ? '▾ ' : '▸ ') + m.title}
              </button>
              {open[m.title] && m.children.map((c) => (
                <Link
                  key={c.to}
                  to={c.to}
                  className={'block ml-3 px-2 py-1 rounded-md ' + (loc.pathname === c.to ? 'bg-accent text-accent-foreground font-medium' : 'hover:bg-muted')}
                >
                  {c.title}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="p-2 border-t border-border flex flex-col gap-1">
          <div className="text-[11px] text-muted-foreground px-1 truncate">{user}</div>
          <Button size="xs" variant="outline" onClick={() => nav('/')}>场景工作台</Button>
          <Button size="xs" variant="ghost" onClick={logout}>退出后台</Button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-auto">
        {err && <div className="p-4 text-sm text-destructive">{err}</div>}
        <Outlet />
      </main>
    </div>
  );
}
