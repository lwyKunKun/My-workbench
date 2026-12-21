import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '../../services/api';
import type { DashboardStats } from '../../types/api';

/** 仪表盘：全局运行状态一屏（对齐旧 dashboard 面板的心智）。 */
export default function DashboardPanel() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');
  const [weeklyMsg, setWeeklyMsg] = useState('');

  useEffect(() => {
    let alive = true;
    api.dashboard()
      .then((s) => { if (alive) setStats(s); })
      .catch((e) => { if (alive) setError(String(e)); });
    return () => { alive = false; };
  }, []);

  async function buildWeekly() {
    try {
      setWeeklyMsg((await api.buildWeekly()).result);
    } catch (e) { setWeeklyMsg(String(e)); }
  }

  if (error) return <div className="panel-empty">{error}</div>;
  if (!stats) return <div className="panel-empty">加载中…</div>;

  const tiles: Array<[string, string | number, boolean]> = [
    ['场景', stats.scenes, false],
    ['今日留痕', stats.actLogsToday, false],
    ['留痕总量', stats.actLogsTotal, false],
    ['待批权限', stats.pendingPermissions, stats.pendingPermissions > 0],
    ['开放派单', stats.openDispatches, stats.openDispatches > 0],
    ['待处理想法', stats.openIdeas, stats.openIdeas > 0],
    ['今日写痕', stats.writesToday, false],
  ];

  return (
    <div className="db-wrap">
      <div className="db-grid">
        {tiles.map(([label, value, warn]) => (
          <div key={label as string} className={'db-tile' + (warn ? ' warn' : '')}>
            <div className="db-num">{value}</div>
            <div className="db-label">{label}</div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start rounded-xl h-auto py-2 px-2.5 text-xs"
        onClick={buildWeekly}
      >
        生成周报素材（review/_周报素材.md）
      </Button>
      {weeklyMsg && <div className="db-weekly-msg">{weeklyMsg}</div>}
    </div>
  );
}
