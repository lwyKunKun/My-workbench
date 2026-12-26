import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, Unauthorized } from '../../services/api';
import type { SceneTask } from '../../types/api';

/**
 * 待办面板（命令场景）：读写后台「任务管理」的同一份任务数据（pw_task），
 * 场景里记一条，后台任务管理立即可见；后台建的到期待办也会出现在这里。
 */
export default function TodoPanel() {
  const [items, setItems] = useState<SceneTask[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const d = await api.sceneTasks();
      setItems(d.items);
      setError('');
    } catch (e) {
      if (!(e instanceof Unauthorized)) setError(String(e));
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  async function add() {
    const v = draft.trim();
    if (!v || busy) return;
    setBusy(true);
    setDraft('');
    try {
      const created = await api.sceneTaskAdd(v);
      setItems((prev) => [created, ...prev.filter((it) => !it.done)]);
      setError('');
    } catch (e) {
      setError(String(e));
      setDraft(v);
    }
    setBusy(false);
  }

  async function toggle(it: SceneTask, done: boolean) {
    if (busy) return;
    setBusy(true);
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done } : x)));
    try {
      const updated = await api.sceneTaskUpdate(it.id, { done });
      setItems((prev) => prev.map((x) => (x.id === it.id ? updated : x)));
      setError('');
    } catch (e) {
      setError(String(e));
      setItems((prev) => prev.map((x) => (x.id === it.id ? it : x)));
    }
    setBusy(false);
  }

  async function remove(it: SceneTask) {
    if (busy) return;
    setBusy(true);
    setItems((prev) => prev.filter((x) => x.id !== it.id));
    try {
      await api.sceneTaskDelete(it.id);
      setError('');
    } catch (e) {
      setError(String(e));
      await reload();
    }
    setBusy(false);
  }

  const undone = items.filter((i) => !i.done).length;

  return (
    <div className="td-wrap">
      <div className="td-add">
        <input
          className="td-input"
          placeholder="加一条，回车确认"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button type="button" size="sm" className="shrink-0" onClick={add} disabled={busy}>加</Button>
      </div>
      {error && <div className="login-error">{error}</div>}
      <div className="td-list">
        {items.map((it) => (
          <div key={it.id} className={'td-row' + (it.done ? ' done' : '')}>
            <input
              type="checkbox"
              checked={it.done}
              disabled={busy}
              onChange={(e) => toggle(it, e.target.checked)}
            />
            <span className="td-text">{it.title}</span>
            {it.source === 'admin' && (
              <span className="td-src" title="来自后台任务管理">后</span>
            )}
            <button
              type="button"
              className="td-del"
              title="删除"
              aria-label="删除待办"
              disabled={busy}
              onClick={() => remove(it)}
            >×</button>
          </div>
        ))}
        {items.length === 0 && !error && <div className="panel-empty">还没有待办</div>}
        {items.length > 0 && (
          <div className="td-foot">{undone > 0 ? `${undone} 条待办` : '✓ 全部完成'} · 与后台任务管理同步</div>
        )}
      </div>
    </div>
  );
}
