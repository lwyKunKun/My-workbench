import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../../services/api';
import type { DispatchOrder } from '../../types/api';

/** 派单面板：台账列表 + 回执 + 简单新建（跨场景协作的看板）。 */
export default function DispatchPanel({ sceneId }: { sceneId: string }) {
  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [toScene, setToScene] = useState('command');
  const [topic, setTopic] = useState('');
  const [ackText, setAckText] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setOrders(await api.dispatches(undefined, 30));
      setError('');
    } catch (e) { setError(String(e)); }
  }, []);

  useEffect(() => { reload(); }, [reload, sceneId]);

  async function create() {
    if (!topic.trim()) return;
    try {
      await api.createDispatch(sceneId, toScene, topic.trim(), '');
      setTopic('');
      reload();
    } catch (e) { alert(String(e)); }
  }

  async function ack(hash: string) {
    try {
      await api.ackDispatch(hash, ackText[hash] || '已完成');
      reload();
    } catch (e) { alert(String(e)); }
  }

  return (
    <div className="dp-wrap">
      <div className="dp-new">
        <select className="dp-to" value={toScene} onChange={(e) => setToScene(e.target.value)}>
          {['command', 'work', 'invest', 'ideas', 'review', 'reading', 'sport', 'wuyefei', 'partner', 'llmwiki']
            .map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          className="dp-topic"
          placeholder="一句话主题…"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && create()}
        />
        <Button type="button" size="sm" className="shrink-0" onClick={create}>派单</Button>
      </div>
      {error && <div className="panel-empty">{error}</div>}
      <div className="dp-list">
        {orders.map((o) => (
          <div key={o.hash} className={'dp-item ' + o.status}>
            <div className="dp-line">
              <span className={'dp-status ' + o.status}>{o.status === 'acked' ? '✓已回执' : '…待办'}</span>
              <span className="dp-topic">{o.topic}</span>
              <span className="dp-route">{o.fromScene} → {o.toScene}</span>
              <span className="dp-hash">{o.hash}</span>
            </div>
            {o.body && <div className="dp-body">{o.body}</div>}
            {o.status === 'acked' && o.ackConclusion && (
              <div className="dp-ack">回执：{o.ackConclusion}</div>
            )}
            {o.status === 'open' && o.toScene === sceneId && (
              <div className="dp-ackrow">
                <input
                  className="dp-ackinput"
                  placeholder="回执结论…"
                  value={ackText[o.hash] ?? ''}
                  onChange={(e) => setAckText((m) => ({ ...m, [o.hash]: e.target.value }))}
                />
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  className="shrink-0 bg-[var(--ok-bg)] text-[var(--ok)] hover:bg-[var(--ok-bg)]"
                  onClick={() => ack(o.hash)}
                >
                  回执
                </Button>
              </div>
            )}
          </div>
        ))}
        {orders.length === 0 && !error && <div className="panel-empty">还没有派单</div>}
      </div>
    </div>
  );
}
