import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { Settings, TrashItem } from '../../types/api';

/** 设置面板（只读展示；LLM key 永不回显明文——旧系统同款规矩）。 */
export default function SettingsPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ model: '', baseUrl: '', apiKey: '' });
  const [saving, setSaving] = useState(false);

  const loadTrash = useCallback(async () => {
    try { setTrash(await api.trash()); } catch { /* admin 才有 */ }
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const cfg = await api.settings();
      setS(cfg);
      setForm({ model: '', baseUrl: '', apiKey: '' });   // 输入框清空 = 不改
    } catch (e) { setError(String(e)); }
    try { setTrash(await api.trash()); } catch { /* admin 才有 */ }
  }, []);

  useEffect(() => {
    api.settings().then(setS).catch((e) => setError(String(e)));
    loadTrash();
  }, [loadTrash]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.updateSettings({
        model: form.model || undefined,
        baseUrl: form.baseUrl || undefined,
        apiKey: form.apiKey || undefined,
      });
      setMsg('✓ 已保存并立即生效（无需重启）');
      await reloadAll();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setSaving(false);
  }

  async function resetDefaults() {
    setSaving(true);
    try {
      await api.updateSettings({ model: '', baseUrl: '', apiKey: '' });
      setMsg('✓ 已恢复默认（环境变量配置）');
      await reloadAll();
    } catch (e) { setError(String(e)); }
    setSaving(false);
  }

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
      <div className="st-row"><span className="st-k">模型</span>
        <input className="st-input" placeholder={s.llm.model} value={form.model}
               onChange={(e) => setForm({ ...form, model: e.target.value })} />
      </div>
      <div className="st-row"><span className="st-k">端点</span>
        <input className="st-input" placeholder={s.llm.baseUrl} value={form.baseUrl}
               onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
      </div>
      <div className="st-row"><span className="st-k">API Key</span>
        <input className="st-input" type="password" placeholder={s.llm.apiKey} value={form.apiKey}
               onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
      </div>
      <div className="st-actions">
        <button className="bs-btn solid" disabled={saving} onClick={save}>保存（立即生效）</button>
        <button className="bs-btn" disabled={saving} onClick={resetDefaults}>恢复默认</button>
        {msg && <span className="st-tip st-msg">{msg}</span>}
      </div>
      <div className="st-row"><span className="st-k">记忆仓库</span><span className="st-path">{s.memoryRoot}</span></div>
      <div className="st-note">
        输入框留空 = 保持现状。API Key 永不回显明文。改完立即生效，无需重启。
        {s.llm.overridden ? ' 当前使用界面覆盖配置。' : ' 当前使用环境变量默认配置。'}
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
