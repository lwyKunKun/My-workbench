import { useEffect, useMemo, useState } from 'react';
import { api, tokenStore, Unauthorized, type AuthUser } from './services/api';
import type { Health, Scene } from './types/api';
import LoginView from './views/LoginView';
import OverviewView from './views/OverviewView';
import PermissionCard from './views/PermissionCard';
import SceneWorkspace from './views/SceneWorkspace';

/**
 * 应用壳：登录守卫 → 左侧场景目录 + 右侧场景工作区；全局权限卡。
 */
export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [health, setHealth] = useState<Health | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState('');   // '' = 总览页
  const [refreshKey, setRefreshKey] = useState(0); // 切回总览时刷新
  // 菜单树：收起的分类集合（localStorage 记忆，键 wb_tree_collapsed）
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('wb_tree_collapsed');
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch { return new Set(); }
  });

  function toggleCat(cat: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      localStorage.setItem('wb_tree_collapsed', JSON.stringify([...next]));
      return next;
    });
  }

  function openScene(id: string) {
    setActiveId(id);
    // 自动展开该场景所在分类（若被收起）
    const sc = scenes.find((x) => x.id === id);
    if (sc && collapsed.has(sc.category || '未分类')) toggleCat(sc.category || '未分类');
  }

  // 启动：有 token 就换用户信息；401 → 回登录页
  useEffect(() => {
    const t = tokenStore.get();
    if (!t) { setChecking(false); return; }
    api.me()
      .then(setUser)
      .catch((e) => { if (e instanceof Unauthorized) tokenStore.clear(); })
      .finally(() => setChecking(false));
  }, []);

  // 登录后拉业务数据（默认停在总览页）
  useEffect(() => {
    if (!user) return;
    api.health().then(setHealth).catch((e) => setError(String(e)));
    api.scenes()
      .then(setScenes)
      .catch((e) => setError(String(e)));
  }, [user]);

  const active = activeId ? scenes.find((s) => s.id === activeId) : undefined;

  const byCategory = useMemo(() => {
    const groups = new Map<string, Scene[]>();
    for (const s of scenes) {
      const key = s.category || '未分类';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    }
    return groups;
  }, [scenes]);

  if (checking) return <div className="login-wrap"><div className="login-card">…</div></div>;
  if (!user) {
    return <LoginView onAuthed={(u) => { setUser(u); }} />;
  }

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand">📋 工作台</div>
        <button
          className={'rail-item' + (activeId === '' ? ' active' : '')}
          onClick={() => { setActiveId(''); setRefreshKey((k) => k + 1); }}
        >
          <span className="rail-icon">🏠</span>
          <span className="rail-name">总览</span>
        </button>
        <div className="rail-sep" />
        {byCategory.size === 0 && <div className="rail-empty">{error ? '后端未就绪' : '加载中…'}</div>}
        {[...byCategory.entries()].map(([cat, list]) => {
          const isCollapsed = collapsed.has(cat);
          return (
            <div key={cat} className="rail-group">
              <button className="rail-cat" onClick={() => toggleCat(cat)}
                      title={isCollapsed ? '展开' : '收起'}>
                <span className="rail-arrow">{isCollapsed ? '▸' : '▾'}</span>
                <span className="rail-cat-name">{cat}</span>
                <span className="rail-cat-n">{list.length}</span>
              </button>
              {!isCollapsed && list.map((s) => (
                <button
                  key={s.id}
                  className={'rail-item' + (s.id === activeId ? ' active' : '')}
                  onClick={() => openScene(s.id)}
                >
                  <span className="rail-icon">{s.icon}</span>
                  <span className="rail-name">{s.name}</span>
                </button>
              ))}
            </div>
          );
        })}
        <div className="rail-user">
          <div className="rail-user-line">
            <span className={'rail-role ' + user.role}>{user.role === 'admin' ? '管' : '员'}</span>
            <span className="rail-username">{user.displayName}</span>
          </div>
          <button
            className="rail-logout"
            onClick={() => { tokenStore.clear(); setUser(null); }}
          >退出</button>
        </div>
        <div className="rail-footer">
          {health ? `● ${health.db === 'connected' ? '已连接' : 'DB 异常'}` : '● 未连接'}
        </div>
      </aside>

      <main className="main">
        {active ? (
          <SceneWorkspace key={active.id} scene={active} />
        ) : (
          <OverviewView
            refreshKey={refreshKey}
            onOpenScene={(id) => setActiveId(id)}
          />
        )}
      </main>

      {user.role === 'admin' && <PermissionCard />}
    </div>
  );
}
