import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { monitorDb } from '../../api/system';

export default function DbPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  async function load() {
    try { setData(await monitorDb()); setErr(''); }
    catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }
  useEffect(() => { load(); }, []);
  const pool = data?.pool || {};
  const server = data?.server || {};
  const activity: any[] = data?.activity || [];
  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-[Georgia,serif]">数据库监控</h2>
          <p className="text-xs text-muted-foreground">HikariCP + PostgreSQL</p>
        </div>
        <Button size="sm" variant="outline" onClick={load}>刷新</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="border rounded-xl bg-card p-4 text-xs space-y-1">
          <h3 className="text-sm font-medium mb-2">连接池</h3>
          {Object.entries(pool).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span className="font-mono break-all text-right">{String(v)}</span></div>
          ))}
        </div>
        <div className="border rounded-xl bg-card p-4 text-xs space-y-1">
          <h3 className="text-sm font-medium mb-2">PostgreSQL</h3>
          {Object.entries(server).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span className="font-mono break-all text-right max-w-[70%]">{String(v)}</span></div>
          ))}
        </div>
      </div>
      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">PID</th><th className="text-left p-2">用户</th><th className="text-left p-2">应用</th>
            <th className="text-left p-2">客户端</th><th className="text-left p-2">状态</th><th className="text-left p-2">时长</th><th className="text-left p-2">SQL</th>
          </tr></thead>
          <tbody>
            {activity.map((a, i) => (
              <tr key={i} className="border-t border-border">
                <td className="p-2">{a.pid}</td><td className="p-2">{a.user}</td><td className="p-2 text-xs">{a.app}</td>
                <td className="p-2 text-xs">{a.client}</td><td className="p-2 text-xs">{a.state}</td>
                <td className="p-2 text-xs">{a.duration}</td>
                <td className="p-2 font-mono text-[11px] max-w-[280px] truncate" title={a.query}>{a.query}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
