import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import { deleteOss, listOss, uploadOss, type OssVo } from '../../api/system';
import { getAdminToken as tok } from '../../api/client';

function fmtSize(n?: number) {
  if (!n) return '0 B';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

export default function OssPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<OssVo[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const d = await listOss({ pageNum, pageSize: 15, originalName: name || undefined });
      setRows(d.rows); setTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }, [pageNum, name]);

  useEffect(() => { load(); }, [load]);

  async function onUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      for (const f of Array.from(files)) {
        const r = await uploadOss(f);
        setMsg(`已上传 ${r.originalName}`);
      }
      await load();
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  function openFile(o: OssVo) {
    const token = tok();
    // 带 token 的新窗口不好塞 header，用 fetch blob
    fetch(`/system/oss/raw/${o.ossId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => {
        if (!r.ok) throw new Error('下载失败');
        return r.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = o.originalName || 'file';
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch((e) => setErr(String(e)));
  }

  const pages = Math.max(1, Math.ceil(total / 15));

  return (
    <PageShell title="文件管理" description="上传下载与文件记录">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <div className="flex gap-2">
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => onUpload(e.target.files)} />
          <Button size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>⬆ 上传</Button>
        </div>
      </div>
      <div className="flex gap-2">
        <Input className="max-w-[200px]" placeholder="原始文件名" value={name} onChange={(e) => setName(e.target.value)} />
        <Button size="sm" variant="outline" onClick={() => { setPageNum(1); load(); }}>搜索</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">ID</th>
            <th className="text-left p-2">文件名</th>
            <th className="text-left p-2">大小</th>
            <th className="text-left p-2">类型</th>
            <th className="text-left p-2">存储</th>
            <th className="text-left p-2">上传人</th>
            <th className="text-left p-2">时间</th>
            <th className="text-left p-2">操作</th>
          </tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.ossId} className="border-t border-border">
                <td className="p-2">{o.ossId}</td>
                <td className="p-2 font-medium max-w-[200px] truncate" title={o.originalName}>{o.originalName}</td>
                <td className="p-2 text-xs">{fmtSize(o.size)}</td>
                <td className="p-2 text-xs">{o.fileSuffix || o.contentType}</td>
                <td className="p-2 text-xs">{o.storageName}</td>
                <td className="p-2 text-xs">{o.createBy}</td>
                <td className="p-2 text-xs whitespace-nowrap">{o.createTime ? new Date(o.createTime).toLocaleString() : ''}</td>
                <td className="p-2 space-x-1 whitespace-nowrap">
                  <Button size="xs" variant="outline" onClick={() => openFile(o)}>下载</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                    const ok = await confirm({
                      title: '删除文件',
                      description: <>确定删除文件 <span className="font-medium text-foreground">{o.originalName}</span>？</>,
                      confirmText: '删除',
                      destructive: true,
                    })
                    if (!ok) return
                    await deleteOss([o.ossId]); load();
                  }}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">{busy ? '…' : '空'}</td></tr>}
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
