import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import {
  activateStorage, addStorage, deleteStorage, listStorage, testStorage, updateStorage,
  type StorageConfig,
} from '../../api/system';

export default function StoragePage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<StorageConfig[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<StorageConfig | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try { setRows(await listStorage()); }
    catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    setBusy(true); setMsg(''); setErr('');
    try {
      if (edit.storageId) await updateStorage(edit);
      else await addStorage(edit);
      setEdit(null); setMsg('已保存'); await load();
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }

  return (
    <PageShell title="对象存储" description="存储配置与启用切换">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <Button size="sm" onClick={() => setEdit({
          storageName: '', provider: 'local', bucketName: 'files', endpoint: '', region: 'local',
          publicRead: true, pathStyle: false, isActive: false, accessKey: '', secretKey: '',
        })}>＋ 新增</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      <div className="border rounded-xl overflow-auto bg-card">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-muted text-xs text-muted-foreground"><tr>
            <th className="text-left p-2">ID</th>
            <th className="text-left p-2">名称</th>
            <th className="text-left p-2">类型</th>
            <th className="text-left p-2">Bucket</th>
            <th className="text-left p-2">启用</th>
            <th className="text-left p-2">路径/端点</th>
            <th className="text-left p-2">操作</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.storageId} className="border-t border-border">
                <td className="p-2">{r.storageId}</td>
                <td className="p-2 font-medium">{r.storageName}</td>
                <td className="p-2">{r.provider}</td>
                <td className="p-2 font-mono text-xs">{r.bucketName}</td>
                <td className="p-2">{r.isActive ? '● 启用' : '○'}</td>
                <td className="p-2 font-mono text-xs max-w-[220px] truncate">{r.localPath || r.endpoint || '—'}</td>
                <td className="p-2 space-x-1 whitespace-nowrap">
                  {!r.isActive && (
                    <Button size="xs" variant="outline" onClick={async () => {
                      if (!r.storageId) return;
                      await activateStorage(r.storageId); setMsg('已切换启用'); load();
                    }}>启用</Button>
                  )}
                  <Button size="xs" variant="outline" onClick={async () => {
                    if (!r.storageId) return;
                    const t = await testStorage(r.storageId);
                    setMsg((t.ok ? '✓ ' : '✗ ') + (t.message || ''));
                  }}>测试</Button>
                  <Button size="xs" variant="outline" onClick={() => setEdit({ ...r, secretKey: '' })}>编辑</Button>
                  <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                    if (!r.storageId) return;
                    const ok = await confirm({
                      title: '删除存储配置',
                      description: <>确定删除存储「{r.storageName || r.storageId}」？</>,
                      confirmText: '删除',
                      destructive: true,
                    })
                    if (!ok) return
                    await deleteStorage(r.storageId); load();
                  }}>删</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">{busy ? '…' : '空'}</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="w-full max-w-lg rounded-2xl border bg-card p-5 space-y-3 max-h-[90dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">{edit.storageId ? '编辑存储' : '新增存储'}</h3>
            <Input placeholder="名称 storageName" value={edit.storageName} disabled={!!edit.storageId}
                   onChange={(e) => setEdit({ ...edit, storageName: e.target.value })} />
            <select className="h-9 w-full rounded-xl border bg-muted px-3 text-sm" value={edit.provider || 'local'}
                    onChange={(e) => setEdit({ ...edit, provider: e.target.value })}>
              <option value="local">local 本机目录</option>
              <option value="s3">s3 兼容（仅配置/测试）</option>
            </select>
            <Input placeholder="bucket / 子目录" value={edit.bucketName || ''}
                   onChange={(e) => setEdit({ ...edit, bucketName: e.target.value })} />
            <Input placeholder="endpoint（s3）" value={edit.endpoint || ''}
                   onChange={(e) => setEdit({ ...edit, endpoint: e.target.value })} />
            <Input placeholder="region" value={edit.region || ''}
                   onChange={(e) => setEdit({ ...edit, region: e.target.value })} />
            <Input placeholder="object 前缀" value={edit.objectPrefix || ''}
                   onChange={(e) => setEdit({ ...edit, objectPrefix: e.target.value })} />
            <Input placeholder="accessKey（s3）" value={edit.accessKey || ''}
                   onChange={(e) => setEdit({ ...edit, accessKey: e.target.value })} />
            <Input type="password" placeholder="secretKey（s3，留空不改）" value={edit.secretKey || ''}
                   onChange={(e) => setEdit({ ...edit, secretKey: e.target.value })} />
            <Input placeholder="备注" value={edit.remark || ''}
                   onChange={(e) => setEdit({ ...edit, remark: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!edit.isActive}
                     onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
              保存后设为启用
            </label>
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
