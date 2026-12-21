import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import {
  addDictData, addDictType, deleteDictData, deleteDictType, listDictData, listDictTypePage,
  updateDictData, updateDictType, type DictData, type DictType,
} from '../../api/system';

const PAGE_SIZE = 10;

export default function DictPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [types, setTypes] = useState<DictType[]>([]);
  const [typeTotal, setTypeTotal] = useState(0);
  const [typePageNum, setTypePageNum] = useState(1);
  const [typeKeyword, setTypeKeyword] = useState('');

  const [active, setActive] = useState<string>('');
  const [data, setData] = useState<DictData[]>([]);

  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [typeForm, setTypeForm] = useState<DictType | null>(null);
  const [dataForm, setDataForm] = useState<DictData | null>(null);

  const loadTypes = useCallback(async () => {
    setBusy(true);
    try {
      const res = await listDictTypePage({
        dictName: typeKeyword || undefined,
        pageNum: typePageNum,
        pageSize: PAGE_SIZE,
      });
      setTypes(res.rows);
      setTypeTotal(res.total);
      // 当前页被删空时回退一页
      if (res.rows.length === 0 && typePageNum > 1) setTypePageNum((p) => p - 1);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }, [typeKeyword, typePageNum]);

  const loadData = useCallback(async (dt: string) => {
    if (!dt) { setData([]); return; }
    try { setData(await listDictData(dt)); }
    catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }, []);

  useEffect(() => { loadTypes(); }, [loadTypes]);
  useEffect(() => { loadData(active); }, [active, loadData]);

  function onSelectType(dictType: string) {
    setActive(dictType);
  }

  async function saveType() {
    if (!typeForm) return;
    setBusy(true);
    try {
      if (typeForm.id) await updateDictType(typeForm); else await addDictType(typeForm);
      setTypeForm(null); setMsg('字典类型已保存'); await loadTypes();
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }

  async function saveData() {
    if (!dataForm) return;
    setBusy(true);
    try {
      const payload = { ...dataForm, dictType: dataForm.dictType || active };
      if (payload.id) await updateDictData(payload); else await addDictData(payload);
      setDataForm(null); setMsg('字典数据已保存'); await loadData(active);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  }

  const typePages = Math.max(1, Math.ceil(typeTotal / PAGE_SIZE));

  return (
    <PageShell title="字典管理" description="字典类型分页管理；字典数据全量展示（供下拉等场景使用）">
      <div className="space-y-4">
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <div className="flex items-center justify-between p-3 border-b border-border">
            <span className="text-sm font-medium">字典类型</span>
            <Button size="xs" onClick={() => setTypeForm({ dictName: '', dictType: '', sort: 0, status: '0' })}>＋ 新增</Button>
          </div>
          <div className="flex gap-2 p-3 pb-0">
            <Input className="max-w-[180px]" placeholder="字典名称" value={typeKeyword}
                   onChange={(e) => { setTypeKeyword(e.target.value); setTypePageNum(1); }} />
            <Button size="xs" variant="outline" onClick={loadTypes} disabled={busy}>搜索</Button>
          </div>
          <table className="w-full text-sm mt-3">
            <thead className="text-xs text-muted-foreground bg-muted"><tr>
              <th className="text-left p-2">名称</th><th className="text-left p-2">标识</th><th className="text-left p-2">操作</th>
            </tr></thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id} className={'border-t border-border cursor-pointer ' + (active === t.dictType ? 'bg-accent/40' : '')}
                    onClick={() => onSelectType(t.dictType)}>
                  <td className="p-2">{t.dictName}</td>
                  <td className="p-2 font-mono text-xs">{t.dictType}</td>
                  <td className="p-2 space-x-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="xs" variant="outline" onClick={() => setTypeForm({ ...t })}>编辑</Button>
                    <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                      if (!t.id) return;
                      const ok = await confirm({
                        title: '删除字典类型',
                        description: <>将同时删除类型 <span className="font-medium text-foreground">{t.dictName}</span> 及其全部字典数据，且不可恢复。</>,
                        confirmText: '删除',
                        destructive: true,
                      })
                      if (!ok) return
                      await deleteDictType([t.id]); loadTypes();
                      if (active === t.dictType) { setActive(''); setData([]); }
                    }}>删</Button>
                  </td>
                </tr>
              ))}
              {types.length === 0 && <tr><td colSpan={3} className="p-4 text-center text-muted-foreground">{busy ? '…' : '空'}</td></tr>}
            </tbody>
          </table>
          <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
            <span>共 {typeTotal} 条 · {typePageNum}/{typePages} 页</span>
            <Button size="xs" variant="outline" disabled={typePageNum <= 1}
                    onClick={() => setTypePageNum((p) => p - 1)}>上一页</Button>
            <Button size="xs" variant="outline" disabled={typePageNum >= typePages}
                    onClick={() => setTypePageNum((p) => p + 1)}>下一页</Button>
          </div>
        </div>

        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <div className="flex items-center justify-between p-3 border-b border-border">
            <span className="text-sm font-medium">数据 · {active || '—'}</span>
            <Button size="xs" disabled={!active} onClick={() => setDataForm({ dictType: active, dictLabel: '', dictValue: '', sort: 0, status: '0' })}>＋ 新增</Button>
          </div>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground bg-muted"><tr>
              <th className="text-left p-2">标签</th><th className="text-left p-2">值</th><th className="text-left p-2">排序</th><th className="text-left p-2">操作</th>
            </tr></thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id} className="border-t border-border">
                  <td className="p-2">{d.dictLabel}</td>
                  <td className="p-2 font-mono text-xs">{d.dictValue}</td>
                  <td className="p-2">{d.sort}</td>
                  <td className="p-2 space-x-1">
                    <Button size="xs" variant="outline" onClick={() => setDataForm({ ...d })}>编辑</Button>
                    <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                      if (!d.id) return;
                      const ok = await confirm({
                        title: '删除字典数据',
                        description: <>确定删除「{d.dictLabel}」？</>,
                        confirmText: '删除',
                        destructive: true,
                      })
                      if (!ok) return
                      await deleteDictData([d.id]); loadData(active);
                    }}>删</Button>
                  </td>
                </tr>
              ))}
              {data.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">{active ? (busy ? '…' : '空') : '先选择左侧字典类型'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {typeForm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setTypeForm(null)}>
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold">{typeForm.id ? '编辑类型' : '新增类型'}</h3>
            <Input placeholder="名称" value={typeForm.dictName} onChange={(e) => setTypeForm({ ...typeForm, dictName: e.target.value })} />
            <Input placeholder="标识 dict_type" value={typeForm.dictType} disabled={!!typeForm.id}
                   onChange={(e) => setTypeForm({ ...typeForm, dictType: e.target.value })} />
            <Input type="number" placeholder="排序" value={typeForm.sort ?? 0}
                   onChange={(e) => setTypeForm({ ...typeForm, sort: Number(e.target.value) })} />
            <select className="h-9 w-full rounded-xl border bg-muted px-3 text-sm" value={typeForm.status || '0'}
                    onChange={(e) => setTypeForm({ ...typeForm, status: e.target.value })}>
              <option value="0">正常</option><option value="1">停用</option>
            </select>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setTypeForm(null)}>取消</Button>
              <Button onClick={saveType} disabled={busy}>保存</Button></div>
          </div>
        </div>
      )}

      {dataForm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setDataForm(null)}>
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold">{dataForm.id ? '编辑数据' : '新增数据'}</h3>
            <Input placeholder="标签" value={dataForm.dictLabel} onChange={(e) => setDataForm({ ...dataForm, dictLabel: e.target.value })} />
            <Input placeholder="值" value={dataForm.dictValue} onChange={(e) => setDataForm({ ...dataForm, dictValue: e.target.value })} />
            <Input type="number" placeholder="排序" value={dataForm.sort ?? 0}
                   onChange={(e) => setDataForm({ ...dataForm, sort: Number(e.target.value) })} />
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDataForm(null)}>取消</Button>
              <Button onClick={saveData} disabled={busy}>保存</Button></div>
          </div>
        </div>
      )}
      </div>
    {confirmDialog}
    </PageShell>
  );
}
