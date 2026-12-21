import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { api } from '../../services/api';
import type { Idea } from '../../types/api';

const STATUSES = ['新想法', '跟进中', '已转交', '放弃'] as const;
const SIZES = [10, 20, 50];

function dayOf(iso?: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  } catch {
    return iso.slice(0, 10);
  }
}

function clip(s: string, n: number): string {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n) + '…';
}

function timeOf(ms?: number | null): string {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch { return String(ms); }
}

/** 弹层内多行输入：与 shadcn Input 同 token，高度自适应 */
function TextArea({
  className,
  ...props
}: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex min-h-[64px] w-full rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground shadow-sm transition-[border-color,box-shadow] duration-300 ease-out placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 resize-y',
        className,
      )}
      {...props}
    />
  );
}

/**
 * 想法库面板：对齐旧系统表格——序号/ID/日期/想法/标签/状态/AI建议/操作，
 * 搜索筛选分页 + 修改/删除/详情（弹层走 shadcn Dialog）。
 */
export default function IdeasPanel() {
  const [rows, setRows] = useState<Idea[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [size, setSize] = useState(10);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [qDraft, setQDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const [edit, setEdit] = useState<Idea | null>(null);
  const [detail, setDetail] = useState<Idea | null>(null);

  const reload = useCallback(async () => {
    setBusy(true);
    try {
      const p = await api.ideas({ status: status || undefined, q: q || undefined, page, size });
      setRows(p.rows);
      setTotal(p.total);
      setPages(p.pages);
      setPage(p.page);
    } catch (e) {
      setMsg(String(e));
    }
    setBusy(false);
  }, [status, q, page, size]);

  useEffect(() => { reload(); }, [reload]);

  async function saveEdit() {
    if (!edit) return;
    setBusy(true);
    try {
      await api.updateIdea(edit.id, {
        text: edit.text,
        tags: edit.tags,
        status: edit.status,
        advice: edit.advice,
      });
      setEdit(null);
      await reload();
      setMsg('✓ 已保存');
    } catch (e) { setMsg(String(e)); }
    setBusy(false);
  }

  async function changeStatus(id: number, st: string) {
    try {
      await api.setIdeaStatus(id, st);
      reload();
    } catch (e) { setMsg(String(e)); }
  }

  async function remove(id: number) {
    if (!window.confirm(`删除想法 #${id}？`)) return;
    try {
      await api.deleteIdea(id);
      reload();
    } catch (e) { setMsg(String(e)); }
  }

  function resetFilters() {
    setQDraft('');
    setQ('');
    setStatus('');
    setPage(1);
  }

  return (
    <div className="ib-wrap">
      <div className="ib-filter">
        <input
          className="ib-input grow"
          placeholder="搜想法 / 标签 / 建议…"
          value={qDraft}
          onChange={(e) => setQDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { setQ(qDraft.trim()); setPage(1); }
          }}
        />
        <select
          className="ib-select"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
        >
          <option value="">全部状态</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button type="button" size="xs" variant="outline" onClick={() => { setQ(qDraft.trim()); setPage(1); }}>搜索</Button>
        <Button type="button" size="xs" variant="outline" onClick={resetFilters}>重置</Button>
        <Button type="button" size="xs" variant="outline" disabled={busy} onClick={reload}>刷新</Button>
      </div>

      {msg && <div className="ib-msg">{msg}</div>}

      <div className="ib-table-wrap">
        <table className="ib-table">
          <thead>
            <tr>
              <th className="c-seq">序号</th>
              <th className="c-id">ID</th>
              <th className="c-date">日期</th>
              <th className="c-text">想法</th>
              <th className="c-st">状态</th>
              <th className="c-adv">AI 建议</th>
              <th className="c-ops">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="c-seq">{(page - 1) * size + i + 1}</td>
                <td className="c-id">#{r.id}</td>
                <td className="c-date">{dayOf(r.createdAt)}</td>
                <td className="c-text" title={r.text}>{clip(r.text, 48)}</td>
                <td className="c-st">
                  <select
                    className={'ib-st ' + stClass(r.status)}
                    value={r.status}
                    onChange={(e) => changeStatus(r.id, e.target.value)}
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="c-adv" title={r.advice || ''}>{clip(r.advice || '—', 36)}</td>
                <td className="c-ops">
                  <Button type="button" variant="link" size="xs" className="h-auto px-1" onClick={() => setEdit({ ...r })}>修改</Button>
                  <Button type="button" variant="link" size="xs" className="h-auto px-1 text-destructive" onClick={() => remove(r.id)}>删除</Button>
                  <Button type="button" variant="link" size="xs" className="h-auto px-1" onClick={() => setDetail(r)}>详情</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="ib-empty">{busy ? '加载中…' : '空——有念头就记下来'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="ib-pager">
        <Button type="button" size="xs" variant="outline" disabled={page <= 1 || busy} onClick={() => setPage((p) => p - 1)}>‹ 上一页</Button>
        <span className="ib-page-n">第 {page}/{pages} 页 · 共 {total} 条</span>
        <select
          className="ib-select"
          value={size}
          onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}
          title="每页条数"
        >
          {SIZES.map((n) => <option key={n} value={n}>{n} 条/页</option>)}
        </select>
        <Button type="button" size="xs" variant="outline" disabled={page >= pages || busy} onClick={() => setPage((p) => p + 1)}>下一页 ›</Button>
      </div>

      {/* ── 修改想法 ── */}
      <Dialog open={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}>
        <DialogContent className="max-w-lg max-h-[min(80dvh,720px)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>修改想法 #{edit?.id}</DialogTitle>
            <DialogDescription>改完点保存；标签用顿号或逗号分隔。</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="idea-text">正文</Label>
                <TextArea
                  id="idea-text"
                  rows={5}
                  value={edit.text}
                  onChange={(e) => setEdit({ ...edit, text: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="idea-tags">标签</Label>
                <Input
                  id="idea-tags"
                  value={edit.tags}
                  onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="idea-status">状态</Label>
                <select
                  id="idea-status"
                  className={cn(
                    'flex h-9 w-full rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground shadow-sm',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                  value={edit.status}
                  onChange={(e) => setEdit({ ...edit, status: e.target.value })}
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="idea-advice">AI 建议</Label>
                <TextArea
                  id="idea-advice"
                  rows={4}
                  value={edit.advice || ''}
                  onChange={(e) => setEdit({ ...edit, advice: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEdit(null)}>取消</Button>
            <Button type="button" disabled={busy} onClick={saveEdit}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 想法详情 ── */}
      <Dialog open={!!detail} onOpenChange={(o) => { if (!o) setDetail(null); }}>
        <DialogContent className="max-w-xl max-h-[min(80dvh,720px)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>想法详情 · #{detail?.id}</DialogTitle>
            <DialogDescription>
              {detail && (
                <>
                  日期 {dayOf(detail.createdAt)}
                  {detail.adviceAt ? ` · 建议于 ${dayOf(detail.adviceAt)}` : ''}
                  {(detail.rounds?.length ?? 0) > 0 ? ` · 接着聊 ${detail.rounds!.length} 轮` : ''}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="grid gap-3 text-sm">
              <div className="grid gap-1.5">
                <div className="text-xs font-medium text-muted-foreground">想法</div>
                <pre className="ib-pre m-0">{detail.text}</pre>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">标签</span>
                {(detail.tags || '').split(/[、,，]/).filter(Boolean).map((t) => (
                  <span key={t} className="ib-tag">{t}</span>
                ))}
                {!(detail.tags || '').trim() && <span className="text-[11px] text-muted-foreground">（无）</span>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">状态</span>
                <span className={'ib-st-pill ' + stClass(detail.status)}>{detail.status}</span>
              </div>

              {(detail.rounds?.length ?? 0) > 0 && (
                <div className="grid gap-1.5">
                  <div className="text-xs font-medium text-muted-foreground">
                    接着聊（{detail.rounds!.length} 轮）
                  </div>
                  <div className="ib-rounds">
                    {detail.rounds!.map((rd, i) => (
                      <div key={i} className="ib-round">
                        <div className="ib-round-h">第 {i + 1} 轮 · {timeOf(rd.at)}</div>
                        {rd.user && (
                          <div className="ib-round-row me"><span className="ib-who">我：</span>{rd.user}</div>
                        )}
                        {rd.ai && (
                          <div className="ib-round-row ai"><span className="ib-who">AI：</span>{rd.ai}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-1.5">
                <div className="text-xs font-medium text-muted-foreground">AI 建议</div>
                <pre className="ib-pre advice m-0">{detail.advice || '（暂无）'}</pre>
                {detail.adviceAt && (
                  <div className="text-[11px] text-muted-foreground">AI 于 {dayOf(detail.adviceAt)} 交卷</div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDetail(null)}>关闭</Button>
            <Button
              type="button"
              onClick={() => {
                if (!detail) return;
                setEdit({ ...detail });
                setDetail(null);
              }}
            >
              修改
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function stClass(st: string): string {
  if (st === '新想法') return 'new';
  if (st === '跟进中') return 'follow';
  if (st === '已转交') return 'done';
  if (st === '放弃') return 'drop';
  return '';
}
