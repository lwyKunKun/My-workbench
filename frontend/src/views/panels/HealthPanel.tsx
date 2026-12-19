import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { CheckItem } from '../../types/api';

/** 体检面板：三件套 / 记忆规模 / 面板 / 挂起派单（翻译旧 doctor 体检）。 */
export default function HealthPanel({ sceneId }: { sceneId: string }) {
  const [items, setItems] = useState<CheckItem[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setError('');
    api.doctor(sceneId)
      .then((list) => { if (alive) setItems(list); })
      .catch((e) => { if (alive) setError(String(e)); });
    return () => { alive = false; };
  }, [sceneId]);

  if (error) return <div className="panel-empty">{error}</div>;

  const bad = items.filter((i) => !i.ok).length;
  return (
    <div className="hp-wrap">
      <div className={'hp-verdict ' + (bad === 0 ? 'ok' : 'warn')}>
        {bad === 0 ? '✓ 全部健康' : `⚠ ${bad} 项需要关注`}
      </div>
      {items.map((i) => (
        <div key={i.name} className="hp-item">
          <span className={'hp-dot ' + (i.ok ? 'ok' : 'bad')}>{i.ok ? '●' : '●'}</span>
          <span className="hp-name">{i.name}</span>
          <span className="hp-detail">{i.detail}</span>
        </div>
      ))}
    </div>
  );
}
