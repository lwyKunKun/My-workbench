import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../services/api';
import type { OverviewData, SceneSummary, TodoItem } from '../types/api';

/**
 * 总览 · 驾驶舱（完全复刻旧工作台总览的语义）：
 *   ① 机主总览条 —— 状态一行 + 问题芯片 + 「现在该做什么」
 *   ② 角色状态卡 —— 正在干什么（§〇 第一行）/ 上次活跃 / 芯片 / 打开
 *   ③ 折叠区 —— 最近动态时间线
 * 数据 15 秒自动刷新。
 */
export default function OverviewView({
  onOpenScene,
  refreshKey,
}: {
  onOpenScene: (id: string) => void;
  refreshKey: number;
}) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api.overview()
      .then((d) => { if (alive) { setData(d); setError(''); } })
      .catch((e) => { if (alive) setError(String(e)); });
    load();
    const timer = window.setInterval(load, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [refreshKey]);

  if (error && !data) return <div className="main-empty">总览加载失败：{error}</div>;
  if (!data) return <div className="main-empty">读状态中…</div>;

  const ck = data.cockpit;
  const g = ck.gate;

  return (
    <>
      {/* ① 机主总览条 */}
      <section className="ck-owner">
        <div className="ck-owner-main">
          <span className="ck-owner-badge">机主</span>
          <div className="ck-owner-title">
            <div className="ck-owner-name">总览</div>
            <div className="ck-owner-sub">
              场景 {data.stats.scenes} 个 · 今日留痕 {data.stats.actLogsToday} ·{' '}
              {g.verdict === 'ok' ? `负载正常 · 可以派活（CPU ${g.cpu}% / 内存 ${g.mem}%）`
                : g.verdict === 'warn' ? `负载吃紧 · 暂停派活（CPU ${g.cpu}% / 内存 ${g.mem}%）`
                : `机器满了 · 别派活（CPU ${g.cpu}% / 内存 ${g.mem}%）`}
            </div>
          </div>
        </div>
        <div className="ck-owner-chips">
          {ck.chips.map((c) => (
            <span key={c.key} className={'ck-chip ' + c.level}>{c.text}</span>
          ))}
        </div>
        <div className="ck-h">现在该做什么{ck.todo.length ? `（${ck.todo.length}）` : ''}</div>
        <div className="ck-todo">
          {ck.todo.filter((t) => t.level !== 'info').length === 0 && ck.todo.length > 0 && (
            <div className="ck-clear">✓ 没有急事。机器能接活，活都有人认领，也没人越界。</div>
          )}
          {ck.todo.filter((t) => t.level !== 'info').map((t) => (
            <TodoRow key={t.what} t={t} onOpenScene={onOpenScene} />
          ))}
          {ck.todo.filter((t) => t.level === 'info').length > 0 && (
            <details className="ck-info-fold">
              <summary>还有 {ck.todo.filter((t) => t.level === 'info').length} 条不急的</summary>
              {ck.todo.filter((t) => t.level === 'info').map((t) => (
                <TodoRow key={t.what} t={t} onOpenScene={onOpenScene} />
              ))}
            </details>
          )}
        </div>
      </section>

      {/* ② 角色状态卡 */}
      <section className="ck-team">
        <div className="ck-h">角色在忙什么</div>
        <div className="ck-cards">
          {ck.roster.map((r) => (
            <SceneCard key={r.id} r={r} onOpenScene={onOpenScene} />
          ))}
        </div>
      </section>

      {/* ③ 折叠区：最近动态 */}
      <details className="ck-tools">
        <summary>
          <span className="ck-tools-title">最近动态与原始数据</span>
          <span className="ck-tools-sub">全场景留痕时间线 · 全局统计数字</span>
        </summary>
        <div className="ck-tools-body">
          <div className="panel-card">
            <header className="panel-head">
              <span className="panel-title">最近动态</span>
              <span className="panel-sub">最近 20 条</span>
              <span className="panel-type">actlog</span>
            </header>
            <div className="panel-body">
              <div className="al-wrap" style={{ height: 'auto', maxHeight: 240 }}>
                {data.recentActs.map((a) => (
                  <div key={a.id} className="al-item">
                    <span className="al-time">{a.ts.slice(5, 16).replace('T', ' ')}</span>
                    <span className="ov-scene">{a.sceneId}</span>
                    <span className={'al-actor ' + (a.actor === 'user' ? 'human' : 'sys')}>
                      {a.actor === 'user' ? '人' : a.actor}
                    </span>
                    <span className="al-action">{a.action}</span>
                    {a.target && <span className="al-target">{a.target}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="panel-card">
            <header className="panel-head">
              <span className="panel-title">原始状态数据</span>
              <span className="panel-type">stats</span>
            </header>
            <div className="panel-body">
              <pre className="ck-json">{JSON.stringify(data.stats, null, 2)}</pre>
            </div>
          </div>
        </div>
      </details>
    </>
  );
}

function TodoRow({ t, onOpenScene }: { t: TodoItem; onOpenScene: (id: string) => void }) {
  return (
    <div className={'ck-todo-item ' + t.level}>
      <div className="ck-todo-what">{t.what}</div>
      <div className="ck-todo-how">{t.how}</div>
      {t.gotoScene && (
        <Button type="button" size="sm" className="shrink-0" onClick={() => onOpenScene(t.gotoScene!)}>
          去处理
        </Button>
      )}
    </div>
  );
}

function SceneCard({ r, onOpenScene }: { r: SceneSummary; onOpenScene: (id: string) => void }) {
  return (
    <div className={'ck-card' + (r.state === 'off' ? ' off' : '')}>
      <div className="ck-card-head">
        <span className="ck-card-icon">{r.icon}</span>
        <span className="ck-card-name">{r.name}</span>
        <span className={'ck-card-state ' + (r.state === 'on' ? 'ok' : 'off')}>
          {r.state === 'on' ? '● 在岗' : r.state === 'idle' ? '◦ 低频' : '○ 沉睡'}
        </span>
      </div>
      <div className="ck-card-doing">
        {r.doing || '（§〇 交接还没写）'}
      </div>
      <div className="ck-card-meta">
        {r.lastActiveAt
          ? `上次活跃 ${relTime(r.lastActiveAt)}${r.lastAction ? ' · ' + r.lastAction : ''}`
          : '还没有留痕'}
      </div>
      {(r.openOrders > 0 || r.sec0Over || r.actsToday > 0) && (
        <div className="ck-card-chips">
          {r.openOrders > 0 && <span className="ck-chip err">{r.openOrders} 张派单等它回</span>}
          {r.sec0Over && <span className="ck-chip err">交接便签超限</span>}
          {r.actsToday > 0 && <span className="ck-chip wait">今天动了 {r.actsToday} 下</span>}
        </div>
      )}
      <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => onOpenScene(r.id)}>
        打开
      </Button>
    </div>
  );
}

function relTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return m + ' 分钟前';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' 小时前';
  const d = Math.floor(h / 24);
  return d + ' 天前';
}
