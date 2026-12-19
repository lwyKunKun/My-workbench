import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { WriteLog } from '../../types/api';

interface TierRule {
  tier: string;
  name: string;
  desc: string;
}

interface Rules {
  ruleOwner: string;
  ruleFiles: string[];
  boardPaths: string[];
  tiers: TierRule[];
}

/** 修改权分档面板：五档规则表 + 最近写痕审计（denied 标红）——地盘表 · 越界审计。 */
export default function AuthorityPanel() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [writes, setWrites] = useState<WriteLog[]>([]);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const [r, w] = await Promise.all([
        fetch('/api/authority/rules').then((x) => x.json() as Promise<Rules>),
        api.recentWrites(undefined, 20),
      ]);
      setRules(r);
      setWrites(w);
      setError('');
    } catch (e) { setError(String(e)); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  if (error) return <div className="panel-empty">{error}</div>;
  if (!rules) return <div className="panel-empty">加载中…</div>;

  const denied = writes.filter((w) => w.result === 'denied').length;

  return (
    <div className="au-wrap">
      <div className="au-section">
        <div className="au-h">地盘规则（五档）</div>
        {rules.tiers.map((t) => (
          <div key={t.tier} className="au-tier">
            <span className={'au-badge ' + t.tier}>{t.tier} 档</span>
            <span className="au-tier-name">{t.name}</span>
            <span className="au-tier-desc">{t.desc}</span>
          </div>
        ))}
      </div>

      <div className="au-section">
        <div className="au-h">A 档规则文件（{rules.ruleOwner} 专管）</div>
        {rules.ruleFiles.map((f) => (
          <div key={f} className="au-file">📕 {f}</div>
        ))}
        <div className="au-h" style={{ marginTop: 8 }}>B 档共享板</div>
        {rules.boardPaths.map((f) => (
          <div key={f} className="au-file">📋 {f}</div>
        ))}
      </div>

      <div className="au-section">
        <div className="au-h">
          最近写痕{denied > 0 ? <span className="au-denied-n">（⚠ {denied} 次被拒）</span> : '（全部放行）'}
        </div>
        {writes.slice(0, 8).map((w) => (
          <div key={w.id} className={'au-w ' + w.result}>
            <span className="au-w-time">{w.ts.slice(5, 16).replace('T', ' ')}</span>
            <span className={'au-w-r ' + w.result}>{w.result === 'ok' ? '✓' : '⛔'}</span>
            <span className="au-w-path">{w.relPath}</span>
          </div>
        ))}
        {writes.length === 0 && <div className="panel-empty">还没有写痕</div>}
      </div>
    </div>
  );
}
