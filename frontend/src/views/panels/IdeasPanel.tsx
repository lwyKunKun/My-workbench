import { useCallback, useEffect, useState } from 'react';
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

/**
 * 想法库面板：对齐旧系统表格——序号/ID/日期/想法/标签/状态/AI建议/操作，
 * 搜索筛选分页 + 修改/删除/详情 + 导出 MD。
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

  async function doExport() {
    setBusy(true);
    try {
      const r = await api.exportIdeas({ status: status || undefined, q: q || undefined });
      setMsg(`✓ 已导出 ${r.count} 条 → ${r.path}`);
      // 顺带复制 markdown
      try { await navigator.clipboard.writeText(r.markdown); setMsg((m) => m + '（已复制到剪贴板）'); } catch { /* ignore */ }
    } catch (e) { setMsg(String(e)); }
    setBusy(false);
  }

  return (
    <div className="ib-wrap">
      <div className="ib-toolbar">
        <span className="ib-spacer" />
        <button className="bs-btn" disabled={busy} onClick={reload}>刷新</button>
        <button className="bs-btn solid" disabled={busy} onClick={doExport}>导出 MD</button>
      </div>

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
        <button className="bs-btn" onClick={() => { setQ(qDraft.trim()); setPage(1); }}>搜索</button>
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
              <th className="c-tags">标签</th>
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
                <td className="c-tags">
                  {(r.tags || '').split(/[、,，]/).filter(Boolean).map((t) => (
                    <span key={t} className="ib-tag">{t}</span>
                  ))}
                </td>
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
                  <button className="ib-op" onClick={() => setEdit({ ...r })}>修改</button>
                  <button className="ib-op danger" onClick={() => remove(r.id)}>删除</button>
                  <button className="ib-op" onClick={() => setDetail(r)}>详情</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="ib-empty">{busy ? '加载中…' : '空——有念头就记下来'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="ib-pager">
        <button className="bs-btn" disabled={page <= 1 || busy} onClick={() => setPage((p) => p - 1)}>‹ 上一页</button>
        <span className="ib-page-n">第 {page}/{pages} 页 · 共 {total} 条</span>
        <select
          className="ib-select"
          value={size}
          onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}
          title="每页条数"
        >
          {SIZES.map((n) => <option key={n} value={n}>{n} 条/页</option>)}
        </select>
        <button className="bs-btn" disabled={page >= pages || busy} onClick={() => setPage((p) => p + 1)}>下一页 ›</button>
      </div>

      {edit && (
        <div className="ib-mask" onClick={() => setEdit(null)}>
          <div className="ib-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="ib-dlg-h">修改想法 #{edit.id}</div>
            <label className="ib-lab">正文</label>
            <textarea className="ib-ta" rows={5} value={edit.text}
                      onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
            <label className="ib-lab">标签</label>
            <input className="ib-input" value={edit.tags}
                   onChange={(e) => setEdit({ ...edit, tags: e.target.value })} />
            <label className="ib-lab">状态</label>
            <select className="ib-select" value={edit.status}
                    onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <label className="ib-lab">AI 建议</label>
            <textarea className="ib-ta" rows={4} value={edit.advice || ''}
                      onChange={(e) => setEdit({ ...edit, advice: e.target.value })} />
            <div className="ib-dlg-acts">
              <button className="bs-btn" onClick={() => setEdit(null)}>取消</button>
              <button className="bs-btn solid" disabled={busy} onClick={saveEdit}>保存</button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="ib-mask" onClick={() => setDetail(null)}>
          <div className="ib-dialog wide" onClick={(e) => e.stopPropagation()}>
            <div className="ib-dlg-h">想法详情 · #{detail.id}</div>
            <div className="ib-detail-line">
              日期 {dayOf(detail.createdAt)}
              {detail.adviceAt ? ` · 建议于 ${dayOf(detail.adviceAt)}` : ''}
              {(detail.rounds?.length ?? 0) > 0 ? ` · 接着聊 ${detail.rounds.length} 轮` : ''}
            </div>
            <div className="ib-detail-sec">
              <div className="ib-lab">想法</div>
              <pre className="ib-pre">{detail.text}</pre>
            </div>
            <div className="ib-detail-meta">
              <span className="ib-lab inline">标签</span>
              {(detail.tags || '').split(/[、,，]/).filter(Boolean).map((t) => (
                <span key={t} className="ib-tag">{t}</span>
              ))}
              {!(detail.tags || '').trim() && <span className="ib-muted">（无）</span>}
            </div>
            <div className="ib-detail-meta">
              <span className="ib-lab inline">状态</span>
              <span className={'ib-st-pill ' + stClass(detail.status)}>{detail.status}</span>
            </div>

            {(detail.rounds?.length ?? 0) > 0 && (
              <div className="ib-detail-sec">
                <div className="ib-lab">接着聊（{detail.rounds.length} 轮）</div>
                <div className="ib-rounds">
                  {detail.rounds.map((rd, i) => (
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

            <div className="ib-detail-sec">
              <div className="ib-lab">AI 建议</div>
              <pre className="ib-pre advice">{detail.advice || '（暂无）'}</pre>
              {detail.adviceAt && (
                <div className="ib-muted">AI 于 {dayOf(detail.adviceAt)} 交卷</div>
              )}
            </div>
            <div className="ib-dlg-acts">
              <button className="bs-btn" onClick={() => setDetail(null)}>关闭</button>
              <button className="bs-btn solid" onClick={() => { setEdit({ ...detail }); setDetail(null); }}>修改</button>
            </div>
          </div>
        </div>
      )}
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
