import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import { addNotice, deleteNotice, listNotice, updateNotice, type NoticeVo } from '../../api/system';

export default function NoticePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<NoticeVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [title, setTitle] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<NoticeVo | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const d = await listNotice({ pageNum, pageSize: 10, noticeTitle: title || undefined });
      setRows(d.rows); setTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }, [pageNum, title]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      if (edit.noticeId) await updateNotice(edit); else await addNotice(edit);
      setEdit(null); setMsg('已保存'); await load();
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }

  const pages = Math.max(1, Math.ceil(total / 10));

  return (
    <PageShell title="通知公告" description="系统通知与公告">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <Button size="sm" onClick={() => setEdit({ noticeTitle: '', noticeType: '1', noticeContent: '', status: '0' })}>＋ 新增</Button>
      </div>
      <div className="flex gap-2">
        <Input className="max-w-[200px]" placeholder="标题" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button size="sm" variant="outline" onClick={() => { setPageNum(1); load(); }}>搜索</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}
      <div className="border rounded-xl overflow-hidden bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">ID</th><th className="text-left p-2">标题</th><th className="text-left p-2">类型</th>
            <th className="text-left p-2">状态</th><th className="text-left p-2">创建人</th><th className="text-left p-2">操作</th>
          </tr></thead>
          <tbody>
            {rows.map((n) => (
              <tr key={n.noticeId} className="border-t border-border">
                <td className="p-2">{n.noticeId}</td>
                <td className="p-2 font-medium">{n.noticeTitle}</td>
                <td className="p-2">{n.noticeType === '2' ? '公告' : '通知'}</td>
                <td className="p-2">{n.status === '0' ? '正常' : '关闭'}</td>
                <td className="p-2 text-muted-foreground">{n.createBy || '—'}</td>
                <td className="p-2 space-x-1">
                  <Button size="xs" variant="outline" onClick={() => setEdit({ ...n })}>编辑</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                    if (!n.noticeId) return;
                    const ok = await confirm({
                      title: '删除通知',
                      description: <>确定删除「{n.noticeTitle}」？</>,
                      confirmText: '删除',
                      destructive: true,
                    })
                    if (!ok) return
                    await deleteNotice([n.noticeId]); load();
                  }}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">{busy ? '…' : '空'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span>共 {total} 条 · 第 {pageNum}/{pages} 页</span>
        <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>上一页</Button>
        <Button size="xs" variant="outline" disabled={pageNum >= pages} onClick={() => setPageNum((p) => p + 1)}>下一页</Button>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="w-full max-w-lg rounded-2xl border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">{edit.noticeId ? '编辑' : '新增'}</h3>
            <Input placeholder="标题" value={edit.noticeTitle} onChange={(e) => setEdit({ ...edit, noticeTitle: e.target.value })} />
            <select className="h-9 w-full rounded-xl border bg-muted px-3 text-sm" value={edit.noticeType || '1'}
                    onChange={(e) => setEdit({ ...edit, noticeType: e.target.value })}>
              <option value="1">通知</option><option value="2">公告</option>
            </select>
            <textarea className="w-full min-h-[120px] rounded-xl border bg-muted p-3 text-sm" placeholder="内容"
                      value={edit.noticeContent || ''} onChange={(e) => setEdit({ ...edit, noticeContent: e.target.value })} />
            <select className="h-9 w-full rounded-xl border bg-muted px-3 text-sm" value={edit.status || '0'}
                    onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
              <option value="0">正常</option><option value="1">关闭</option>
            </select>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEdit(null)}>取消</Button>
              <Button disabled={busy} onClick={save}>保存</Button>
            </div>
          </div>
        </div>
      )}
      </div>
    {confirmDialog}
    </PageShell>
  );
}
