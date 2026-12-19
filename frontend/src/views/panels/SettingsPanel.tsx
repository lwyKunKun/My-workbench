import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { Settings } from '../../types/api';

/** 设置面板（只读展示；LLM key 永不回显明文——旧系统同款规矩）。 */
export default function SettingsPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.settings().then(setS).catch((e) => setError(String(e)));
  }, []);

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
    </div>
  );
}
