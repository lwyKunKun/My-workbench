import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { ActLog } from '../../types/api';

/** 最近留痕面板：act_logs 时间线（进入场景 / 派单 / 批准写入…）。 */
export default function ActLogPanel({ sceneId }: { sceneId: string }) {
  const [acts, setActs] = useState<ActLog[]>([]);

  useEffect(() => {
    let alive = true;
    api.recentActs(sceneId, 60)
      .then((list) => { if (alive) setActs(list); })
      .catch(() => { if (alive) setActs([]); });
    return () => { alive = false; };
  }, [sceneId]);

  return (
    <div className="al-wrap">
      {acts.map((a) => (
        <div key={a.id} className="al-item">
          <span className="al-time">{a.ts.slice(11, 19)}</span>
          <span className={'al-actor ' + (a.actor === 'user' ? 'human' : 'sys')}>
            {a.actor === 'user' ? '人' : a.actor}
          </span>
          <span className="al-action">{a.action}</span>
          {a.target && <span className="al-target">{a.target}</span>}
        </div>
      ))}
      {acts.length === 0 && <div className="panel-empty">这个场景还没有留痕</div>}
    </div>
  );
}
