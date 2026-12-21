import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell';
import { Input } from '@/admin/components/ui/input';
import {
  addJob, changeJobStatus, cleanJobLog, deleteJob, deleteJobLog, listJob, listJobLog, runJob, updateJob,
  type JobLogVo, type JobVo,
} from '../../api/system';

export default function JobPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [rows, setRows] = useState<JobVo[]>([]);
  const [logs, setLogs] = useState<JobLogVo[]>([]);
  const [total, setTotal] = useState(0);
  const [logTotal, setLogTotal] = useState(0);
  const [pageNum] = useState(1);
  const [logPage, setLogPage] = useState(1);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState<JobVo | null>(null);
  const [tab, setTab] = useState<'job' | 'log'>('job');

  const load = useCallback(async () => {
    try {
      const d = await listJob({ pageNum, pageSize: 10 });
      setRows(d.rows); setTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }, [pageNum]);

  const loadLogs = useCallback(async () => {
    try {
      const d = await listJobLog({ pageNum: logPage, pageSize: 15 });
      setLogs(d.rows); setLogTotal(d.total);
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }, [logPage]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === 'log') loadLogs(); }, [tab, loadLogs]);

  async function save() {
    if (!edit) return;
    try {
      if (edit.jobId) await updateJob(edit); else await addJob({ ...edit, status: edit.status || '1' });
      setEdit(null); setMsg('已保存'); load();
    } catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
  }

  return (
    <PageShell title="定时任务" description="任务调度与执行日志">
      <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div />
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'job' ? 'default' : 'outline'} onClick={() => setTab('job')}>任务</Button>
          <Button size="sm" variant={tab === 'log' ? 'default' : 'outline'} onClick={() => setTab('log')}>日志</Button>
          {tab === 'job' && (
            <Button size="sm" onClick={() => setEdit({
              jobName: '', invokeTarget: 'demoTask.ping', cronExpression: '0 */5 * * * ?', status: '1', jobGroup: 'DEFAULT',
            })}>＋ 新增</Button>
          )}
          {tab === 'log' && (
            <Button size="sm" variant="outline" className="text-destructive" onClick={async () => {
              const ok = await confirm({
                title: '清空任务日志',
                description: '将删除全部定时任务执行日志，且不可恢复。',
                confirmText: '清空',
                destructive: true,
              })
              if (!ok) return
              await cleanJobLog(); loadLogs();
            }}>清空日志</Button>
          )}
        </div>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      {msg && <p className="text-xs text-[var(--ok)]">{msg}</p>}

      {tab === 'job' ? (
        <>
          <div className="border rounded-xl overflow-auto bg-card">
            <table className="w-full text-sm min-w-[800px]">
              <thead className="bg-muted text-xs text-muted-foreground"><tr>
                <th className="text-left p-2">ID</th><th className="text-left p-2">名称</th><th className="text-left p-2">Cron</th>
                <th className="text-left p-2">目标</th><th className="text-left p-2">状态</th><th className="text-left p-2">调度</th><th className="text-left p-2">操作</th>
              </tr></thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.jobId} className="border-t border-border">
                    <td className="p-2">{j.jobId}</td>
                    <td className="p-2 font-medium">{j.jobName}</td>
                    <td className="p-2 font-mono text-xs">{j.cronExpression}</td>
                    <td className="p-2 font-mono text-xs">{j.invokeTarget}</td>
                    <td className="p-2">{j.status === '0' ? '运行' : '暂停'}</td>
                    <td className="p-2 text-xs">{j.running ? '已挂载' : '—'}</td>
                    <td className="p-2 space-x-1 whitespace-nowrap">
                      <Button size="xs" variant="outline" onClick={async () => {
                        if (!j.jobId) return;
                        await changeJobStatus(j.jobId, j.status === '0' ? '1' : '0'); load();
                      }}>{j.status === '0' ? '暂停' : '启动'}</Button>
                      <Button size="xs" variant="outline" onClick={async () => {
                        if (!j.jobId) return;
                        await runJob(j.jobId); setMsg('已触发执行'); setTab('log'); loadLogs();
                      }}>执行一次</Button>
                      <Button size="xs" variant="outline" onClick={() => setEdit({ ...j })}>编辑</Button>
                      <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                        if (!j.jobId) return;
                        const ok = await confirm({
                          title: '删除定时任务',
                          description: <>确定删除任务「{j.jobName}」？</>,
                          confirmText: '删除',
                          destructive: true,
                        })
                        if (!ok) return
                        await deleteJob([j.jobId]); load();
                      }}>删</Button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">空</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-muted-foreground">共 {total} 条</div>
        </>
      ) : (
        <>
          <div className="border rounded-xl overflow-auto bg-card">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-muted text-xs text-muted-foreground"><tr>
                <th className="text-left p-2">ID</th><th className="text-left p-2">任务</th><th className="text-left p-2">状态</th>
                <th className="text-left p-2">消息</th><th className="text-left p-2">开始</th><th className="text-left p-2">结束</th><th className="text-left p-2">操作</th>
              </tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.jobLogId} className="border-t border-border">
                    <td className="p-2">{l.jobLogId}</td>
                    <td className="p-2">{l.jobName}<div className="font-mono text-[10px] text-muted-foreground">{l.invokeTarget}</div></td>
                    <td className="p-2">{l.status === '0' ? '成功' : '失败'}</td>
                    <td className="p-2 text-xs max-w-[240px] truncate" title={l.exceptionInfo || l.jobMessage}>{l.jobMessage}{l.exceptionInfo ? ' · ' + l.exceptionInfo : ''}</td>
                    <td className="p-2 text-xs whitespace-nowrap">{l.startTime ? new Date(l.startTime).toLocaleString() : ''}</td>
                    <td className="p-2 text-xs whitespace-nowrap">{l.stopTime ? new Date(l.stopTime).toLocaleString() : ''}</td>
                    <td className="p-2">
                      <Button size="xs" variant="ghost" className="text-destructive" onClick={async () => {
                        await deleteJobLog([l.jobLogId]); loadLogs();
                      }}>删</Button>
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">空</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2 text-xs items-center text-muted-foreground">
            <span>共 {logTotal}</span>
            <Button size="xs" variant="outline" disabled={logPage <= 1} onClick={() => setLogPage((p) => p - 1)}>上一页</Button>
            <Button size="xs" variant="outline" onClick={() => setLogPage((p) => p + 1)}>下一页</Button>
          </div>
        </>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-[Georgia,serif]">{edit.jobId ? '编辑任务' : '新增任务'}</h3>
            <Input placeholder="任务名称" value={edit.jobName} onChange={(e) => setEdit({ ...edit, jobName: e.target.value })} />
            <Input placeholder="invoke_target（demoTask.ping）" value={edit.invokeTarget}
                   onChange={(e) => setEdit({ ...edit, invokeTarget: e.target.value })} />
            <Input placeholder="Cron（0 */5 * * * ?）" value={edit.cronExpression}
                   onChange={(e) => setEdit({ ...edit, cronExpression: e.target.value })} />
            <Input placeholder="备注" value={edit.remark || ''} onChange={(e) => setEdit({ ...edit, remark: e.target.value })} />
            <select className="h-9 w-full rounded-xl border bg-muted px-3 text-sm" value={edit.status || '1'}
                    onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
              <option value="1">暂停</option>
              <option value="0">运行</option>
            </select>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEdit(null)}>取消</Button>
              <Button onClick={save}>保存</Button>
            </div>
          </div>
        </div>
      )}
      </div>
    {confirmDialog}
    </PageShell>
  );
}
