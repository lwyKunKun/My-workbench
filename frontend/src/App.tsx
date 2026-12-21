import { useEffect, useMemo, useState } from 'react';
import { api, tokenStore, Unauthorized, type AuthUser } from './services/api';
import type { CategoryInfo, TrashItem } from './types/api';
import type { Health, Scene } from './types/api';
import LoginView from './views/LoginView';
import OverviewView from './views/OverviewView';
import PermissionCard from './views/PermissionCard';
import SceneWorkspace from './views/SceneWorkspace';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * 应用壳：登录守卫 → 左侧场景目录 + 右侧场景工作区；全局权限卡。
 * 弹窗 / 右键菜单 / 主按钮走 shadcn 原语；壳与 panel 网格仍用既有 class。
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

  async function deleteCategory() {
    const cat = delCatOpen;
    if (!cat?.id) return;
    try {
      await api.deleteCategory(cat.id);
      setDelCatOpen(null);
      setDialogErr('');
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
      setDialogErr('');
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
      api.scenes().then(setScenes).catch(() => {});
      refreshCats();
    } catch (e) { setDialogErr(String(e instanceof Error ? e.message : e)); }
  }

  function openScene(id: string) {
    setActiveId(id);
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

  const moveOptions = useMemo(() => {
    const names = cats.map((c) => c.name);
    if (moveTarget && !names.includes(moveTarget)) names.push(moveTarget);
    return names;
  }, [cats, moveTarget]);

  if (checking) return <div className="login-wrap"><div className="login-card">…</div></div>;
  if (!user) {
    return <LoginView onAuthed={(u) => { setUser(u); }} />;
  }

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand">📋 工作台</div>
        <button
          type="button"
          className={'rail-item' + (activeId === '' ? ' active' : '')}
          onClick={() => { setActiveId(''); setRefreshKey((k) => k + 1); }}
        >
          <span className="rail-icon">🏠</span>
          <span className="rail-name">总览</span>
        </button>
        <div className="rail-sep" />
        {byCategory.size === 0 && <div className="rail-empty">{error ? '后端未就绪' : '加载中…'}</div>}
        <div className="rail-tools">
          <button
            type="button"
            className="rail-newcat"
            onClick={() => { setNewCatOpen(true); setDialogErr(''); setNewCatName(''); }}
          >
            ＋ 新分类
          </button>
        </div>
        {[...byCategory.entries()].map(([cat, list]) => {
          const isCollapsed = collapsed.has(cat);
          const ci = cats.find((c) => c.name === cat);
          return (
            <div key={cat} className="rail-group">
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <button
                    type="button"
                    className="rail-cat"
                    onClick={() => toggleCat(cat)}
                    title={isCollapsed ? '展开' : '收起'}
                    aria-label={isCollapsed ? `展开分类 ${cat}` : `收起分类 ${cat}`}
                  >
                    <span className="rail-arrow">{isCollapsed ? '▸' : '▾'}</span>
                    <span className="rail-cat-name">{cat}</span>
                    <span className="rail-cat-n">{list.length}</span>
                  </button>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem
                    onSelect={() => {
                      if (ci) { setRenameOpen(ci); setRenameName(ci.name); setDialogErr(''); }
                    }}
                  >
                    ✎ 重命名分类…
                  </ContextMenuItem>
                  <ContextMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => {
                      if (ci) { setDelCatOpen(ci); setDialogErr(''); }
                    }}
                  >
                    🗑 删除分类…（场景移到未分类）
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
              {!isCollapsed && list.map((s) => (
                <ContextMenu key={s.id}>
                  <ContextMenuTrigger asChild>
                    <button
                      type="button"
                      className={'rail-item' + (s.id === activeId ? ' active' : '')}
                      onClick={() => openScene(s.id)}
                    >
                      <span className="rail-icon">{s.icon}</span>
                      <span className="rail-name">{s.name}</span>
                    </button>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    <ContextMenuItem onSelect={() => openScene(s.id)}>
                      ↗ 打开场景
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={() => {
                        setRenSceneOpen({ sceneId: s.id, sceneName: s.name });
                        setRenSceneName(s.name);
                        setDialogErr('');
                      }}
                    >
                      ✎ 场景重命名…
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={() => {
                        setMoveOpen({ sceneId: s.id, sceneName: s.name });
                        setMoveTarget(cat);
                        setDialogErr('');
                      }}
                    >
                      ⇄ 移动到分类…
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => { setDelSceneOpen(s); setDialogErr(''); }}
                    >
                      🗑 删除场景…
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              ))}
            </div>
          );
        })}
        {user.role === 'admin' && (
          <button type="button" className="rail-trash" onClick={openTrash}>
            🗑 回收站{trashItems.length > 0 ? `（${trashItems.length}）` : ''}
          </button>
        )}
        <div className="rail-user">
          <div className="rail-user-line">
            <span className={'rail-role ' + user.role}>{user.role === 'admin' ? '管' : '员'}</span>
            <span className="rail-username">{user.displayName}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-2 py-1 text-[11px] text-muted-foreground hover:text-destructive"
            onClick={() => { tokenStore.clear(); setUser(null); }}
          >
            退出
          </Button>
        </div>
        <a className="rail-trash" href="/admin" style={{ textDecoration: 'none', marginTop: 4 }}>
          ⚙ 管理后台
        </a>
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

      {/* ── 新分类 ── */}
      <Dialog open={newCatOpen} onOpenChange={(o) => { setNewCatOpen(o); if (!o) setDialogErr(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新加一个分类</DialogTitle>
            <DialogDescription>
              分类是菜单树里的「枝」：先建出来，再把场景移进去。分类名别跟场景重名
              （重了就分不清哪行是分类哪行是场景）。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="new-cat-name">分类名</Label>
            <Input
              id="new-cat-name"
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createCategory()}
            />
            {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNewCatOpen(false)}>取消</Button>
            <Button type="button" onClick={createCategory}>建好了</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 删分类 ── */}
      <Dialog open={!!delCatOpen} onOpenChange={(o) => { if (!o) { setDelCatOpen(null); setDialogErr(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删掉分类「{delCatOpen?.name}」</DialogTitle>
            <DialogDescription asChild>
              <div>
                {delCatOpen && delCatOpen.sceneCount > 0
                  ? <>这个分类下有 <b>{delCatOpen.sceneCount}</b> 个场景。它们会移到「未分类」，
                     <b>场景本身不会删</b>。</>
                  : '这个分类是空的，直接删除。'}
              </div>
            </DialogDescription>
          </DialogHeader>
          {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDelCatOpen(null)}>取消</Button>
            <Button type="button" variant="destructive" onClick={deleteCategory}>删分类</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 场景重命名 ── */}
      <Dialog open={!!renSceneOpen} onOpenChange={(o) => { if (!o) { setRenSceneOpen(null); setDialogErr(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>场景重命名</DialogTitle>
            <DialogDescription>
              只改菜单里的显示名。场景 id、记忆目录、面板布局都不动。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="ren-scene-name">新场景名</Label>
            <Input
              id="ren-scene-name"
              autoFocus
              value={renSceneName}
              onChange={(e) => setRenSceneName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && renameScene()}
            />
            {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenSceneOpen(null)}>取消</Button>
            <Button type="button" onClick={renameScene}>改名</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 删场景 ── */}
      <Dialog open={!!delSceneOpen} onOpenChange={(o) => { if (!o) { setDelSceneOpen(null); setDialogErr(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删掉场景「{delSceneOpen?.name}」</DialogTitle>
            <DialogDescription asChild>
              <div>
                会删掉：场景配置、它的全部面板、记忆目录。
                记忆会<b>移到回收站</b>（.trash/），需要时可以还原。
                留痕、回执、台账这些<b>历史记录不会删</b>。
              </div>
            </DialogDescription>
          </DialogHeader>
          {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDelSceneOpen(null)}>取消</Button>
            <Button type="button" variant="destructive" onClick={deleteScene}>确认删除</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 回收站 ── */}
      <Dialog open={trashOpen} onOpenChange={setTrashOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>🗑 回收站</DialogTitle>
            <DialogDescription>
              已删除的场景都在这里。还原后场景、面板、记忆一起回来。
            </DialogDescription>
          </DialogHeader>
          {trashMsg && <p className="text-xs text-[var(--ok)]">{trashMsg}</p>}
          <div className="max-h-[40dvh] overflow-y-auto flex flex-col gap-1">
            {trashItems.map((t) => (
              <div key={t.trashName} className="flex items-center gap-2 border-b border-dashed border-border py-2 text-[12.5px]">
                <span className="font-semibold shrink-0">{t.sceneId}</span>
                <span className="flex-1 text-[11px] text-muted-foreground">
                  {new Date(t.deletedAt).toLocaleString('zh-CN')}
                </span>
                <Button type="button" size="sm" onClick={() => restoreTrash(t.trashName)}>还原</Button>
              </div>
            ))}
            {trashItems.length === 0 && !trashMsg && (
              <p className="text-[11px] text-muted-foreground">
                回收站是空的——删过的场景会出现在这里，随时可还原
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTrashOpen(false)}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 分类重命名 ── */}
      <Dialog open={!!renameOpen} onOpenChange={(o) => { if (!o) { setRenameOpen(null); setDialogErr(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>分类重命名</DialogTitle>
            <DialogDescription>
              把「{renameOpen?.name}」改成新名字。挂在下面的 {renameOpen?.sceneCount ?? 0} 个场景会跟着走，
              它们的记忆目录名不变（只改菜单里的分类归属）。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="ren-cat-name">新分类名</Label>
            <Input
              id="ren-cat-name"
              autoFocus
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && renameCategory()}
            />
            {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenameOpen(null)}>取消</Button>
            <Button type="button" onClick={renameCategory}>改名</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 移动场景 ── */}
      <Dialog open={!!moveOpen} onOpenChange={(o) => { if (!o) { setMoveOpen(null); setDialogErr(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>移动「{moveOpen?.sceneName}」到…</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label>目标分类</Label>
            <Select value={moveTarget} onValueChange={setMoveTarget}>
              <SelectTrigger aria-label="目标分类">
                <SelectValue placeholder="选择分类" />
              </SelectTrigger>
              <SelectContent>
                {moveOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}{!cats.find((c) => c.name === name) ? '（当前）' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">目标分类不存在时会自动创建</p>
            {dialogErr && <p className="text-xs text-destructive">{dialogErr}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoveOpen(null)}>取消</Button>
            <Button type="button" onClick={() => moveSceneTo(moveTarget)}>移动</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
