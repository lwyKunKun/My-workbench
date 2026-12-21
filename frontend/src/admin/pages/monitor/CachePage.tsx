import { useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import {
  monitorCache, monitorCacheClear, monitorCacheKeys, monitorCacheNames, monitorCacheValue,
} from '../../api/system';

export default function CachePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [info, setInfo] = useState<Record<string, string>>({});
  const [dbSize, setDbSize] = useState(0);
  const [names, setNames] = useState<Record<string, string>>({});
  const [activePrefix, setActivePrefix] = useState('');
  const [keys, setKeys] = useState<string[]>([]);
  const [value, setValue] = useState<unknown>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    setErr('');
    try {
      const [a, n] = await Promise.all([monitorCache(), monitorCacheNames()]);
      setInfo(a.info || {});
      setDbSize(a.dbSize || 0);
      setNames(n);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }
  useEffect(() => { load(); }, []);

  async function loadKeys(prefix: string) {
    setActivePrefix(prefix);
    setValue(null);
    try { setKeys(await monitorCacheKeys(prefix || '')); }
    catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }

  const highlight = ['redis_version', 'used_memory_human', 'connected_clients', 'uptime_in_seconds', 'role'];

  return (
    <PageShell title="缓存监控" description={`Redis 状态与键值 · 共 ${dbSize} 个键`}>
      <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div />
        <Button size="sm" variant="outline" onClick={load}>刷新</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {highlight.map((k) => (
          <div key={k} className="border rounded-xl bg-card p-3 text-xs">
            <div className="text-muted-foreground">{k}</div>
            <div className="font-mono text-sm mt-1">{info[k] ?? '—'}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="border rounded-xl bg-card p-3 space-y-2">
          <div className="text-sm font-medium">缓存组</div>
          {Object.entries(names).map(([label, prefix]) => (
            <button key={label} type="button"
              className={'block w-full text-left text-xs px-2 py-1.5 rounded-md ' + (activePrefix === prefix ? 'bg-accent' : 'hover:bg-muted')}
              onClick={() => loadKeys(prefix)}>
              {label}<div className="font-mono text-[10px] text-muted-foreground truncate">{prefix || '*'}</div>
            </button>
          ))}
        </div>
        <div className="border rounded-xl bg-card p-3 space-y-2 lg:col-span-1 max-h-[420px] overflow-auto">
          <div className="text-sm font-medium">键列表 ({keys.length})</div>
          {keys.map((k) => (
            <div key={k} className="flex gap-1 items-start">
              <button type="button" className="flex-1 text-left font-mono text-[11px] hover:underline break-all"
                      onClick={async () => {
                        try { setValue(await monitorCacheValue(k)); } catch (e) { setErr(String(e)); }
                      }}>{k}</button>
              <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                const ok = await confirm({
                  title: '删除缓存键',
                  description: <>确定删除键 <code className="rounded bg-muted px-1 text-xs">{k}</code>？</>,
                  confirmText: '删除',
                  destructive: true,
                })
                if (!ok) return
                await monitorCacheClear(k); setMsg('已删除'); loadKeys(activePrefix); load();
              }}>删</Button>
            </div>
          ))}
          {keys.length === 0 && <div className="text-xs text-muted-foreground">选择左侧缓存组</div>}
        </div>
        <div className="border rounded-xl bg-card p-3 space-y-2 max-h-[420px] overflow-auto">
          <div className="text-sm font-medium">值</div>
          <pre className="text-[11px] whitespace-pre-wrap bg-muted p-2 rounded-lg">{value == null ? '—' : JSON.stringify(value, null, 2)}</pre>
        </div>
      </div>
      </div>
    {confirmDialog}
    </PageShell>
  );
}
