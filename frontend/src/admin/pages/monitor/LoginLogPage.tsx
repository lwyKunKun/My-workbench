import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import { cleanLoginLog, deleteLoginLog, listLoginLog, type LoginLogVo } from '../../api/system';

export default function LoginLogPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<LoginLogVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [userName, setUserName] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await listLoginLog({ pageNum, pageSize: 15, userName: userName || undefined });
      setRows(d.rows); setTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }, [pageNum, userName]);

  useEffect(() => { load(); }, [load]);
  const pages = Math.max(1, Math.ceil(total / 15));

  return (
    <PageShell title="登录日志" description="后台登录记录">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <Button size="sm" variant="outline" className="text-destructive" onClick={async () => {
          const ok = await confirm({
            title: '清空登录日志',
            description: '将删除全部登录日志记录，且不可恢复。确定继续？',
            confirmText: '清空',
            destructive: true,
          })
          if (!ok) return
          await cleanLoginLog(); load();
        }}>清空</Button>
      </div>
      <div className="flex gap-2">
        <Input className="max-w-[160px]" placeholder="用户名" value={userName} onChange={(e) => setUserName(e.target.value)} />
        <Button size="sm" variant="outline" onClick={() => { setPageNum(1); load(); }}>搜索</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">ID</th><th className="text-left p-2">用户</th><th className="text-left p-2">IP</th>
            <th className="text-left p-2">状态</th><th className="text-left p-2">消息</th><th className="text-left p-2">时间</th><th className="text-left p-2">操作</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.infoId} className="border-t border-border">
                <td className="p-2">{r.infoId}</td>
                <td className="p-2">{r.userName}</td>
                <td className="p-2 text-xs">{r.ipaddr}</td>
                <td className="p-2">{r.status === '0' ? '成功' : '失败'}</td>
                <td className="p-2 text-xs max-w-[200px] truncate">{r.msg}</td>
                <td className="p-2 text-xs whitespace-nowrap">{r.loginTime ? new Date(r.loginTime).toLocaleString() : ''}</td>
                <td className="p-2">
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                    await deleteLoginLog([r.infoId]); load();
                  }}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">空</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2 text-xs items-center text-muted-foreground">
        <span>共 {total} 条 · 第 {pageNum}/{pages} 页</span>
        <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>上一页</Button>
        <Button size="xs" variant="outline" disabled={pageNum >= pages} onClick={() => setPageNum((p) => p + 1)}>下一页</Button>
      </div>
      </div>
    {confirmDialog}
    </PageShell>
  );
}
