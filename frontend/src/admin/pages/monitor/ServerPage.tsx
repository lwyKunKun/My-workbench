import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { monitorServer } from '../../api/system';

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded-xl bg-card p-4 space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="text-xs text-muted-foreground space-y-1">{children}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: unknown }) {
  return <div className="flex justify-between gap-3"><span>{k}</span><span className="text-foreground font-mono">{String(v ?? '—')}</span></div>;
}

export default function ServerPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setErr('');
    try { setData(await monitorServer()); }
    catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  const cpu = data?.cpu || {};
  const mem = data?.mem || {};
  const jvm = data?.jvm || {};
  const sys = data?.sys || {};
  const files: any[] = data?.files || [];
  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-[Georgia,serif]">服务监控</h2>
          <p className="text-xs text-muted-foreground">CPU / 内存 / JVM / 磁盘</p>
        </div>
        <Button size="sm" variant="outline" disabled={busy} onClick={load}>刷新</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <Card title="CPU">
          <Row k="核心数" v={cpu.cpuNum} /><Row k="总使用率%" v={cpu.total} />
          <Row k="用户%" v={cpu.used} /><Row k="系统%" v={cpu.sys} />
          <Row k="空闲%" v={cpu.free} />
        </Card>
        <Card title="内存 (GB)">
          <Row k="总量" v={mem.total} /><Row k="已用" v={mem.used} />
          <Row k="剩余" v={mem.free} /><Row k="使用率%" v={mem.usageRate} />
        </Card>
        <Card title="JVM (MB)">
          <Row k="总量" v={jvm.total} /><Row k="已用" v={jvm.used} />
          <Row k="最大" v={jvm.max} /><Row k="使用率%" v={jvm.usageRate} />
          <Row k="版本" v={jvm.version} /><Row k="运行时长" v={jvm.runTime} />
        </Card>
        <Card title="系统">
          <Row k="主机" v={sys.computerName} /><Row k="IP" v={sys.computerIp} />
          <Row k="系统" v={sys.osName} /><Row k="架构" v={sys.osArch} />
        </Card>
      </div>
      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">挂载点</th><th className="text-left p-2">类型</th>
            <th className="text-left p-2">总量GB</th><th className="text-left p-2">已用</th>
            <th className="text-left p-2">剩余</th><th className="text-left p-2">使用%</th>
          </tr></thead>
          <tbody>
            {files.map((f, i) => (
              <tr key={i} className="border-t border-border">
                <td className="p-2 font-mono text-xs">{f.dirName}</td>
                <td className="p-2 text-xs">{f.sysTypeName}</td>
                <td className="p-2">{f.total}</td><td className="p-2">{f.used}</td>
                <td className="p-2">{f.free}</td><td className="p-2">{f.usage}</td>
              </tr>
            ))}
            {files.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">{busy ? '采集中…' : '无磁盘数据'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
