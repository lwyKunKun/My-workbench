import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../../services/api';
import type { AgentRun, Settings, TrashItem } from '../../types/api';

/** 设置面板：模型配置 + 主动 Agent + 回收站。 */
export default function SettingsPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ model: '', baseUrl: '', apiKey: '' });
  const [saving, setSaving] = useState(false);

  // 主动 Agent
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [runScene, setRunScene] = useState('wuyefei');
  const [runTask, setRunTask] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentMsg, setAgentMsg] = useState('');
  const [scenes, setScenes] = useState<Array<{ id: string; name: string }>>([]);

  const loadTrash = useCallback(async () => {
    try { setTrash(await api.trash()); } catch { /* admin 才有 */ }
  }, []);

  const loadRuns = useCallback(async () => {
    try { setRuns(await api.agentRuns(undefined, 15)); } catch { /* admin */ }
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const cfg = await api.settings();
      setS(cfg);
      setForm({ model: '', baseUrl: '', apiKey: '' });
    } catch (e) { setError(String(e)); }
    try { setTrash(await api.trash()); } catch { /* admin */ }
    try { setRuns(await api.agentRuns(undefined, 15)); } catch { /* admin */ }
  }, []);

  useEffect(() => {
    api.settings().then(setS).catch((e) => setError(String(e)));
    loadTrash();
    loadRuns();
    api.scenes().then((list) => setScenes(list.map((x) => ({ id: x.id, name: x.name })))).catch(() => {});
  }, [loadTrash, loadRuns]);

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

  async function triggerRun() {
    if (!runScene) return;
    setAgentBusy(true);
    setAgentMsg('运行中…（可能需要几十秒）');
    try {
      const r = await api.agentRun(runScene, runTask || undefined);
      setAgentMsg(r.status === 'ok'
        ? `✓ ${r.sceneId} 完成（会话 ${r.sessionId}）`
        : `⚠ ${r.sceneId} 失败：${r.errorMsg || r.status}`);
      loadRuns();
    } catch (e) {
      setAgentMsg(e instanceof Error ? e.message : String(e));
    }
    setAgentBusy(false);
  }

  async function triggerPatrol() {
    setAgentBusy(true);
    setAgentMsg('巡检已提交后台…');
    try {
      const r = await api.agentPatrol();
      setAgentMsg(`✓ ${r.note}`);
      // 稍后刷新列表
      setTimeout(() => loadRuns(), 8000);
    } catch (e) {
      setAgentMsg(e instanceof Error ? e.message : String(e));
    }
    setAgentBusy(false);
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
        <Button type="button" size="sm" disabled={saving} onClick={save}>保存（立即生效）</Button>
        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={resetDefaults}>恢复默认</Button>
        {msg && <span className="st-tip st-msg">{msg}</span>}
      </div>
      <div className="st-row"><span className="st-k">记忆仓库</span><span className="st-path">{s.memoryRoot}</span></div>
      <div className="st-note">
        输入框留空 = 保持现状。API Key 永不回显明文。改完立即生效，无需重启。
        {s.llm.overridden ? ' 当前使用界面覆盖配置。' : ' 当前使用环境变量默认配置。'}
      </div>

      <div className="st-trash">
        <div className="au-h">🤖 主动 Agent（无头运行 · 晨间巡检）</div>
        <div className="st-note" style={{ marginBottom: 6 }}>
          每天 08:30 自动巡检全部场景；也可手动触发。结果写入 command/巡检/当日.md，每次运行会建「无头 · …」会话。
        </div>
        <div className="st-row">
          <span className="st-k">场景</span>
          <select className="st-input" value={runScene} onChange={(e) => setRunScene(e.target.value)}>
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>{sc.name}（{sc.id}）</option>
            ))}
          </select>
        </div>
        <div className="st-row">
          <span className="st-k">任务</span>
          <input className="st-input" placeholder="留空 = 默认巡检模板" value={runTask}
                 onChange={(e) => setRunTask(e.target.value)} />
        </div>
        <div className="st-actions">
          <Button type="button" size="sm" disabled={agentBusy} onClick={triggerRun}>跑一次</Button>
          <Button type="button" size="sm" variant="outline" disabled={agentBusy} onClick={triggerPatrol}>全场景巡检</Button>
          <Button type="button" size="sm" variant="outline" disabled={agentBusy} onClick={loadRuns}>刷新记录</Button>
        </div>
        {agentMsg && <div className="st-tip st-msg">{agentMsg}</div>}
        <div className="ag-runs">
          {runs.map((r) => (
            <div key={r.id} className="ag-run">
              <span className={'ag-st ' + r.status}>{r.status}</span>
              <span className="ag-sc">{r.sceneId}</span>
              <span className="ag-tr">{r.trigger}</span>
              <span className="ag-tm">{new Date(r.startedAt).toLocaleString('zh-CN')}</span>
              <div className="ag-body">
                {r.status === 'error'
                  ? (r.errorMsg || '失败')
                  : (r.resultText || '（无输出）').slice(0, 280)}
              </div>
            </div>
          ))}
          {runs.length === 0 && <div className="st-tip">还没有运行记录</div>}
        </div>
      </div>

      <div className="st-trash">
        <div className="au-h">🗑 回收站（已删场景 · 可一键还原）</div>
        {trash.map((t) => (
          <div key={t.trashName} className="st-trash-row">
            <span className="st-trash-scene">{t.sceneId}</span>
            <span className="st-trash-time">
              删除于 {new Date(t.deletedAt).toLocaleString('zh-CN')}
            </span>
            <Button type="button" size="xs" onClick={() => restore(t.trashName)}>还原</Button>
          </div>
        ))}
        {trash.length === 0 && <div className="st-tip">回收站是空的</div>}
      </div>
    </div>
  );
}
