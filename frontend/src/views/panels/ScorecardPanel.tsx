import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { Scorecard } from '../../types/api';

/** 评分卡面板（偏好标准）：硬条件统计 + 红线 + 加分项（旧评分卡.json 结构）。 */
export default function ScorecardPanel() {
  const [cards, setCards] = useState<Scorecard[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.scorecards().then(setCards).catch((e) => setError(String(e)));
  }, []);

  if (error) return <div className="panel-empty">{error}</div>;
  if (cards.length === 0) return <div className="panel-empty">还没有评分卡</div>;

  return (
    <div className="sc-wrap">
      {cards.map((c) => {
        let hard: Record<string, string> = {};
        let red: string[] = [];
        let bonus: Record<string, { score: number; note: string }> = {};
        try { hard = JSON.parse(c.hardJson ?? '{}'); } catch { /* ignore */ }
        try { red = JSON.parse(c.redJson ?? '[]'); } catch { /* ignore */ }
        try { bonus = JSON.parse(c.bonusJson ?? '{}'); } catch { /* ignore */ }
        const vals = Object.values(hard);
        const pass = vals.filter((v) => v === 'pass').length;
        const fail = vals.filter((v) => v === 'fail').length;
        const unknown = vals.filter((v) => v === 'unknown').length;
        const bonusSum = Object.values(bonus).reduce((s, b) => s + (b?.score ?? 0), 0);
        return (
          <div key={c.id} className="sc-card">
            <div className="sc-head">
              <span className="sc-name">{c.name}</span>
              <span className="sc-sum">
                硬条件 {pass}✓ {fail}✗ {unknown}? ／ 加分 {bonusSum > 0 ? '+' : ''}{bonusSum}
              </span>
            </div>
            <div className="sc-hard">
              {Object.entries(hard).map(([k, v]) => (
                <span key={k} className={'sc-h ' + v} title={`${k}: ${v}`}>{k}</span>
              ))}
            </div>
            {red.length > 0 && <div className="sc-red">红线命中：{red.join('、')}</div>}
            {Object.keys(bonus).length > 0 && (
              <div className="sc-bonus">
                {Object.entries(bonus).map(([k, b]) => (
                  <span key={k} className={b.score > 0 ? 'pos' : b.score < 0 ? 'neg' : 'zero'}>
                    {k}{b.score > 0 ? `+${b.score}` : b.score !== 0 ? `${b.score}` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
