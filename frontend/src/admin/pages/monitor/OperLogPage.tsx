import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import { cleanOperLog, deleteOperLog, listOperLog, type OperLogVo } from '../../api/system';

export default function OperLogPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<OperLogVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [title, setTitle] = useState('');
  const [operName, setOperName] = useState('');
  const [err, setErr] = useState('');
  const [detail, setDetail] = useState<OperLogVo | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await listOperLog({ pageNum, pageSize: 15, title: title || undefined, operName: operName || undefined });
      setRows(d.rows); setTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }, [pageNum, title, operName]);

  useEffect(() => { load(); }, [load]);
  const pages = Math.max(1, Math.ceil(total / 15));

  return (
    <PageShell title="操作日志" description="后台操作审计">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <Button size="sm" variant="outline" className="text-destructive" onClick={async () => {
          const ok = await confirm({
            title: '清空操作日志',
            description: '将删除全部操作日志记录，且不可恢复。确定继续？',
            confirmText: '清空',
            destructive: true,
          })
          if (!ok) return
          await cleanOperLog(); load();
        }}>清空</Button>
      </div>
      <div className="flex gap-2 flex-wrap">
        <Input className="max-w-[140px]" placeholder="模块标题" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input className="max-w-[140px]" placeholder="操作人" value={operName} onChange={(e) => setOperName(e.target.value)} />
        <Button size="sm" variant="outline" onClick={() => { setPageNum(1); load(); }}>搜索</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[800px]">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">ID</th><th className="text-left p-2">标题</th><th className="text-left p-2">类型</th>
            <th className="text-left p-2">操作人</th><th className="text-left p-2">URL</th><th className="text-left p-2">IP</th>
            <th className="text-left p-2">状态</th><th className="text-left p-2">耗时</th><th className="text-left p-2">时间</th><th className="text-left p-2">操作</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.operId} className="border-t border-border">
                <td className="p-2">{r.operId}</td>
                <td className="p-2">{r.title}</td>
                <td className="p-2 text-xs">{r.businessType}</td>
                <td className="p-2">{r.operName}</td>
                <td className="p-2 font-mono text-xs max-w-[160px] truncate">{r.requestMethod} {r.operUrl}</td>
                <td className="p-2 text-xs">{r.operIp}</td>
                <td className="p-2">{r.status === '0' ? '成功' : '失败'}</td>
                <td className="p-2 text-xs">{r.costTime ?? 0}ms</td>
                <td className="p-2 text-xs whitespace-nowrap">{r.operTime ? new Date(r.operTime).toLocaleString() : ''}</td>
                <td className="p-2 space-x-1">
                  <Button size="xs" variant="outline" onClick={() => setDetail(r)}>详情</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                    await deleteOperLog([r.operId]); load();
                  }}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">空</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2 text-xs items-center text-muted-foreground">
        <span>共 {total} 条 · 第 {pageNum}/{pages} 页</span>
        <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>上一页</Button>
        <Button size="xs" variant="outline" disabled={pageNum >= pages} onClick={() => setPageNum((p) => p + 1)}>下一页</Button>
      </div>
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setDetail(null)}>
          <div className="w-full max-w-lg rounded-2xl border bg-card p-5 space-y-2 text-sm max-h-[80dvh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">操作详情 #{detail.operId}</h3>
            <pre className="text-xs whitespace-pre-wrap bg-muted p-3 rounded-xl">{JSON.stringify(detail, null, 2)}</pre>
            <div className="flex justify-end"><Button variant="outline" onClick={() => setDetail(null)}>关闭</Button></div>
          </div>
        </div>
      )}
      </div>
    {confirmDialog}
    </PageShell>
  );
}
