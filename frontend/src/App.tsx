import { useEffect, useMemo, useState } from 'react';
import { api, tokenStore, Unauthorized, type AuthUser } from './services/api';
import type { CategoryInfo, TrashItem } from './types/api';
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
  const [cats, setCats] = useState<CategoryInfo[]>([]);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [moveOpen, setMoveOpen] = useState<{ sceneId: string; sceneName: string } | null>(null);
  const [moveTarget, setMoveTarget] = useState('');
  const [renameOpen, setRenameOpen] = useState<CategoryInfo | null>(null);
  const [renameName, setRenameName] = useState('');
  const [dialogErr, setDialogErr] = useState('');
  const [delCatOpen, setDelCatOpen] = useState<CategoryInfo | null>(null);
  const [renSceneOpen, setRenSceneOpen] = useState<{ sceneId: string; sceneName: string } | null>(null);
  const [renSceneName, setRenSceneName] = useState('');
  const [delSceneOpen, setDelSceneOpen] = useState<Scene | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
  const [trashMsg, setTrashMsg] = useState('');
  // 右键上下文菜单（分类/场景通用）
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    kind: 'cat' | 'scene';
    cat?: string;
    catId?: number | null;
    canDelete?: boolean;
    sceneId?: string;
    sceneName?: string;
    curCat?: string;
  } | null>(null);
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

  async function refreshCats() {
    try { setCats(await api.categories()); } catch { /* 静默 */ }
  }

  async function createCategory() {
    if (!newCatName.trim()) { setDialogErr('分类名必填'); return; }
    try {
      await api.createCategory(newCatName.trim());
      setNewCatOpen(false);
      setNewCatName('');
      setDialogErr('');
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  async function deleteCategory(c?: CategoryInfo) {
    const cat = c ?? delCatOpen;
    if (!cat?.id) return;
    try {
      await api.deleteCategory(cat.id);
      if (!c) setDelCatOpen(null);   // 弹窗流程才关弹窗；右键直删无需
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  async function renameScene() {
    if (!renSceneOpen || !renSceneName.trim()) { setDialogErr('场景名必填'); return; }
    try {
      await api.renameScene(renSceneOpen.sceneId, renSceneName.trim());
      setRenSceneOpen(null);
      setDialogErr('');
      api.scenes().then(setScenes).catch(() => {});
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  async function openTrash() {
    setTrashOpen(true);
    setTrashMsg('');
    try { setTrashItems(await api.trash()); } catch (e) { setTrashMsg(String(e)); }
  }

  async function restoreTrash(name: string) {
    try {
      const r = await api.restoreTrash(name);
      setTrashMsg(r.result);
      setTrashItems(await api.trash());
      api.scenes().then(setScenes).catch(() => {});
      refreshCats();
    } catch (e) { setTrashMsg(String(e)); }
  }

  async function deleteScene() {
    if (!delSceneOpen) return;
    try {
      await api.deleteScene(delSceneOpen.id);
      setDelSceneOpen(null);
      if (activeId === delSceneOpen.id) setActiveId('');
      api.scenes().then(setScenes).catch(() => {});
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  async function renameCategory() {
    if (!renameOpen || !renameName.trim()) { setDialogErr('分类名必填'); return; }
    if (!renameOpen.id) { setDialogErr('该分类未注册，无法重命名'); return; }
    const oldName = renameOpen.name;
    try {
      await api.renameCategory(renameOpen.id, renameName.trim());
      setRenameOpen(null);
      setDialogErr('');
      // localStorage 里存的收起状态用的是分类名，同步更新
      try {
        const saved = localStorage.getItem('wb_tree_collapsed');
        if (saved) {
          const arr = JSON.parse(saved) as string[];
          if (arr.includes(oldName)) {
            localStorage.setItem('wb_tree_collapsed',
              JSON.stringify(arr.map((n) => (n === oldName ? renameName.trim() : n))));
          }
        }
        setCollapsed((prev) => {
          if (!prev.has(oldName)) return prev;
          const next = new Set(prev);
          next.delete(oldName);
          next.add(renameName.trim());
          return next;
        });
      } catch { /* ignore */ }
      api.scenes().then(setScenes).catch(() => {});
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  async function moveSceneTo(catName: string) {
    if (!moveOpen || !catName) return;
    try {
      await api.moveSceneCategory(moveOpen.sceneId, catName);
      setMoveOpen(null);
      setDialogErr('');
      // 刷新场景列表（category 变了）与分类计数
      api.scenes().then(setScenes).catch(() => {});
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    return () => {
      window.removeEventListener('click', close);
    };
  }, [ctxMenu]);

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
    api.categories().then(setCats).catch(() => { /* 静默 */ });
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
        <div className="rail-tools">
          <button className="rail-newcat" onClick={() => { setNewCatOpen(true); setDialogErr(''); setNewCatName(''); }}>
            ＋ 新分类
          </button>
        </div>
        {[...byCategory.entries()].map(([cat, list]) => {
          const isCollapsed = collapsed.has(cat);
          return (
            <div key={cat} className="rail-group">
              <button
                className="rail-cat"
                onClick={() => toggleCat(cat)}
                title={isCollapsed ? '展开' : '收起'}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const ci = cats.find((c) => c.name === cat);
                  setCtxMenu({
                    x: Math.min(e.clientX, window.innerWidth - 200),
                    y: Math.min(e.clientY, window.innerHeight - 120),
                    kind: 'cat', cat,
                    catId: ci?.id ?? null,
                    canDelete: !!(ci?.registered && list.length === 0),
                  });
                }}>
                <span className="rail-arrow">{isCollapsed ? '▸' : '▾'}</span>
                <span className="rail-cat-name">{cat}</span>
                <span className="rail-cat-n">{list.length}</span>
              </button>
              {!isCollapsed && list.map((s) => (
                <button
                  key={s.id}
                  className={'rail-item' + (s.id === activeId ? ' active' : '')}
                  onClick={() => openScene(s.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCtxMenu({
                      x: Math.min(e.clientX, window.innerWidth - 200),
                      y: Math.min(e.clientY, window.innerHeight - 180),
                      kind: 'scene',
                      sceneId: s.id,
                      sceneName: s.name,
                      curCat: cat,
                    });
                  }}
                >
                  <span className="rail-icon">{s.icon}</span>
                  <span className="rail-name">{s.name}</span>
                </button>
              ))}
            </div>
          );
        })}
        {user.role === 'admin' && (
          <button className="rail-trash" onClick={openTrash}>
            🗑 回收站{trashItems.length > 0 ? `（${trashItems.length}）` : ''}
          </button>
        )}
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

      {newCatOpen && (
        <div className="dlg-mask" onClick={() => setNewCatOpen(false)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">新加一个分类</div>
            <p className="dlg-desc">
              分类是菜单树里的「枝」：先建出来，再把场景移进去。分类名别跟场景重名
              （重了就分不清哪行是分类哪行是场景）。
            </p>
            <label className="dlg-label">分类名</label>
            <input
              className="dlg-input" autoFocus value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createCategory()}
            />
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setNewCatOpen(false)}>取消</button>
              <button className="dlg-btn solid" onClick={createCategory}>建好了</button>
            </div>
          </div>
        </div>
      )}

      {delCatOpen && (
        <div className="dlg-mask" onClick={() => setDelCatOpen(null)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">删掉分类「{delCatOpen.name}」</div>
            <p className="dlg-desc">
              {delCatOpen.sceneCount > 0
                ? <>这个分类下有 <b>{delCatOpen.sceneCount}</b> 个场景。它们会移到「未分类」，
                   <b>场景本身不会删</b>。</>
                : '这个分类是空的，直接删除。'}
            </p>
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setDelCatOpen(null)}>取消</button>
              <button className="dlg-btn solid danger" onClick={() => deleteCategory()}>删分类</button>
            </div>
          </div>
        </div>
      )}

      {renSceneOpen && (
        <div className="dlg-mask" onClick={() => setRenSceneOpen(null)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">场景重命名</div>
            <p className="dlg-desc">
              只改菜单里的显示名。场景 id、记忆目录、面板布局都不动。
            </p>
            <label className="dlg-label">新场景名</label>
            <input
              className="dlg-input" autoFocus value={renSceneName}
              onChange={(e) => setRenSceneName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && renameScene()}
            />
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setRenSceneOpen(null)}>取消</button>
              <button className="dlg-btn solid" onClick={renameScene}>改名</button>
            </div>
          </div>
        </div>
      )}

      {delSceneOpen && (
        <div className="dlg-mask" onClick={() => setDelSceneOpen(null)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">删掉场景「{delSceneOpen.name}」</div>
            <p className="dlg-desc">
              会删掉：场景配置、它的全部面板、记忆目录。
              记忆会<b>移到回收站</b>（.trash/），需要时可以还原。
              留痕、回执、台账这些<b>历史记录不会删</b>。
            </p>
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setDelSceneOpen(null)}>取消</button>
              <button className="dlg-btn solid danger" onClick={deleteScene}>确认删除</button>
            </div>
          </div>
        </div>
      )}

      {ctxMenu && (
        <div
          className="ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {ctxMenu.kind === 'cat' ? (
            <>
              <button className="ctx-item" onClick={() => {
                const ci = cats.find((c) => c.name === ctxMenu.cat);
                if (ci) { setRenameOpen(ci); setRenameName(ci.name); }
                setCtxMenu(null);
              }}>✎ 重命名分类…</button>
              <button className="ctx-item danger" onClick={() => {
                const ci = cats.find((c) => c.name === ctxMenu.cat);
                if (ci) setDelCatOpen(ci);
                setCtxMenu(null);
              }}>🗑 删除分类…（场景移到未分类）</button>
            </>
          ) : (
            <>
              <button className="ctx-item" onClick={() => {
                if (ctxMenu.sceneId) openScene(ctxMenu.sceneId);
                setCtxMenu(null);
              }}>↗ 打开场景</button>
              <button className="ctx-item" onClick={() => {
                setRenSceneOpen({ sceneId: ctxMenu.sceneId!, sceneName: ctxMenu.sceneName! });
                setRenSceneName(ctxMenu.sceneName!);
                setCtxMenu(null);
              }}>✎ 场景重命名…</button>
              <button className="ctx-item" onClick={() => {
                setMoveOpen({ sceneId: ctxMenu.sceneId!, sceneName: ctxMenu.sceneName! });
                setMoveTarget(ctxMenu.curCat || '');
                setCtxMenu(null);
              }}>⇄ 移动到分类…</button>
              <button className="ctx-item danger" onClick={() => {
                const sc = scenes.find((x) => x.id === ctxMenu.sceneId);
                if (sc) setDelSceneOpen(sc);
                setCtxMenu(null);
              }}>🗑 删除场景…</button>
            </>
          )}
        </div>
      )}

      {trashOpen && (
        <div className="dlg-mask" onClick={() => setTrashOpen(false)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">🗑 回收站</div>
            <p className="dlg-desc">已删除的场景都在这里。还原后场景、面板、记忆一起回来。</p>
            {trashMsg && <div className="dlg-tip st-msg">{trashMsg}</div>}
            {trashItems.map((t) => (
              <div key={t.trashName} className="dlg-row">
                <span className="dlg-row-name">{t.sceneId}</span>
                <span className="dlg-row-time">
                  {new Date(t.deletedAt).toLocaleString('zh-CN')}
                </span>
                <button className="bs-btn solid" onClick={() => restoreTrash(t.trashName)}>还原</button>
              </div>
            ))}
            {trashItems.length === 0 && !trashMsg && (
              <div className="dlg-tip">回收站是空的——删过的场景会出现在这里，随时可还原</div>
            )}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setTrashOpen(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      {renameOpen && (
        <div className="dlg-mask" onClick={() => setRenameOpen(null)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">分类重命名</div>
            <p className="dlg-desc">
              把「{renameOpen.name}」改成新名字。挂在下面的 {renameOpen.sceneCount} 个场景会跟着走，
              它们的记忆目录名不变（只改菜单里的分类归属）。
            </p>
            <label className="dlg-label">新分类名</label>
            <input
              className="dlg-input" autoFocus value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && renameCategory()}
            />
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setRenameOpen(null)}>取消</button>
              <button className="dlg-btn solid" onClick={renameCategory}>改名</button>
            </div>
          </div>
        </div>
      )}

      {moveOpen && (
        <div className="dlg-mask" onClick={() => setMoveOpen(null)}>
          <div className="dlg-card" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-title">移动「{moveOpen.sceneName}」到…</div>
            <label className="dlg-label">目标分类</label>
            <select
              className="dlg-input" autoFocus value={moveTarget}
              onChange={(e) => setMoveTarget(e.target.value)}
            >
              {cats.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              {!cats.find((c) => c.name === moveTarget) && <option value={moveTarget}>{moveTarget}（当前）</option>}
            </select>
            <div className="dlg-tip">目标分类不存在时会自动创建</div>
            {dialogErr && <div className="login-error">{dialogErr}</div>}
            <div className="dlg-actions">
              <button className="dlg-btn" onClick={() => setMoveOpen(null)}>取消</button>
              <button className="dlg-btn solid" onClick={() => moveSceneTo(moveTarget)}>移动</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
