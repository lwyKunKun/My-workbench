import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { Settings, TrashItem } from '../../types/api';

/** 设置面板（只读展示；LLM key 永不回显明文——旧系统同款规矩）。 */
export default function SettingsPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [msg, setMsg] = useState('');

  const loadTrash = useCallback(async () => {
    try { setTrash(await api.trash()); } catch { /* admin 才有 */ }
  }, []);

  useEffect(() => {
    api.settings().then(setS).catch((e) => setError(String(e)));
    loadTrash();
  }, [loadTrash]);

  async function restore(name: string) {
    try {
      setMsg(await (await api.restoreTrash(name)).result);
      loadTrash();
    } catch (e) { setMsg(String(e)); }
  }

  if (error) return <div className="panel-empty">{error}</div>;
  if (!s) return <div className="panel-empty">加载中…</div>;

  return (
    <div className="st-wrap">
      <div className="st-row"><span className="st-k">模型</span><span>{s.llm.model}</span></div>
      <div className="st-row"><span className="st-k">端点</span><span>{s.llm.baseUrl}</span></div>
      <div className="st-row"><span className="st-k">API Key</span><span className="st-key">{s.llm.apiKey}</span></div>
      <div className="st-row"><span className="st-k">记忆仓库</span><span className="st-path">{s.memoryRoot}</span></div>
      <div className="st-note">
        修改方式：环境变量 WB_LLM_MODEL / DEEPSEEK_API_KEY / WB_MEMORY_ROOT（改后重启后端）
      </div>

      <div className="st-trash">
        <div className="au-h">🗑 回收站（已删场景 · 可一键还原）</div>
        {trash.map((t) => (
          <div key={t.trashName} className="st-trash-row">
            <span className="st-trash-scene">{t.sceneId}</span>
            <span className="st-trash-time">
              删除于 {new Date(t.deletedAt).toLocaleString('zh-CN')}
            </span>
            <button className="bs-btn solid" onClick={() => restore(t.trashName)}>还原</button>
          </div>
        ))}
        {trash.length === 0 && <div className="st-tip">回收站是空的</div>}
        {msg && <div className="st-tip st-msg">{msg}</div>}
      </div>
    </div>
  );
}
