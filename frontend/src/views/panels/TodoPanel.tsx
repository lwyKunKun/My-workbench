import { useCallback, useEffect, useState } from 'react';

interface TodoItem {
  text: string;
  done: boolean;
}

const TODO_PATH = '_共享记忆/_待办.md';

/**
 * 待办面板（命令场景）：读写共享待办板（B 档共享板）。
 * 机主的面板操作直接写回（留写痕），AI 改这个文件才走审批。
 */
export default function TodoPanel() {
  const [items, setItems] = useState<TodoItem[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const r = await fetch(`/api/fs/read?path=${encodeURIComponent(TODO_PATH)}`);
      if (!r.ok) { setItems([]); return; }
      const d = await r.json() as { content: string };
      setItems(parse(d.content));
      setError('');
    } catch (e) { setError(String(e)); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  async function save(next: TodoItem[]) {
    setBusy(true);
    setItems(next);
    try {
      const md = '# 待办板\n\n' + next.map((it) => `- [${it.done ? 'x' : ' '}] ${it.text}`).join('\n') + '\n';
      const res = await fetch('/api/memory/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: TODO_PATH, content: md }),
      });
      if (!res.ok) throw new Error(`写回失败 ${res.status}`);
    } catch (e) { setError(String(e)); }
    setBusy(false);
  }

  function add() {
    const v = draft.trim();
    if (!v) return;
    setDraft('');
    save([...items, { text: v, done: false }]);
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
        <button className="bs-btn solid" onClick={add} disabled={busy}>加</button>
      </div>
      {error && <div className="login-error">{error}</div>}
      <div className="td-list">
        {items.map((it, i) => (
          <div key={i} className={'td-row' + (it.done ? ' done' : '')}>
            <input
              type="checkbox"
              checked={it.done}
              disabled={busy}
              onChange={(e) => {
                const next = [...items];
                next[i] = { ...it, done: e.target.checked };
                save(next);
              }}
            />
            <span className="td-text">{it.text}</span>
            <button
              className="td-del"
              title="删除"
              disabled={busy}
              onClick={() => save(items.filter((_, j) => j !== i))}
            >×</button>
          </div>
        ))}
        {items.length === 0 && !error && <div className="panel-empty">还没有待办</div>}
        {items.length > 0 && (
          <div className="td-foot">{undone > 0 ? `${undone} 条待办` : '✓ 全部完成'} · 落盘 _共享记忆/_待办.md</div>
        )}
      </div>
    </div>
  );
}

/** 解析 markdown checkbox 行（- [ ] / - [x]）。 */
function parse(md: string): TodoItem[] {
  const out: TodoItem[] = [];
  for (const line of md.split('\n')) {
    const m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (m) out.push({ done: m[1].toLowerCase() === 'x', text: m[2].trim() });
  }
  return out;
}
