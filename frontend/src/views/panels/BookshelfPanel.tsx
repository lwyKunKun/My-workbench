import { useCallback, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { api } from '../../services/api';
import type { Book } from '../../types/api';

interface ShelfData {
  counts: { total: number; reading: number; want: number; done: number };
  groups: { reading: Book[]; want: Book[]; done: Book[]; other: Book[] };
}

/** 书架面板（阅读场景）：分组书行 + 加一本 + 继续阅读（内嵌阅读器）+ 十格进度条。 */
export default function BookshelfPanel() {
  const [data, setData] = useState<ShelfData | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState('');
  const [page, setPage] = useState('');
  // 阅读器：非 null 时接管面板视图
  const [reader, setReader] = useState<{ book: Book; body: string } | null>(null);
  // 加一本表单
  const [adding, setAdding] = useState(false);
  const [nf, setNf] = useState({ title: '', author: '', totalPage: '', status: '想读' });
  // 书架 tabs 筛选：'' 全部 / reading / want / done
  // ⚠ 必须放在所有条件 return 之前——hooks 不能在早退分支后面调用（React error #310）
  const [filter, setFilter] = useState<'' | 'reading' | 'want' | 'done'>('');

  const reload = useCallback(async () => {
    try { setData(await api.books()); setError(''); }
    catch (e) { setError(String(e)); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  async function updateProgress(b: Book) {
    const n = parseInt(page, 10);
    if (isNaN(n)) return;
    try {
      await api.bookProgress(b.path, n);
      setEditing('');
      if (reader && reader.book.path === b.path) {
        setReader({ ...reader, book: { ...b, currentPage: n } });
      }
      reload();
    } catch (e) { alert(String(e)); }
  }

  async function openBook(b: Book) {
    try {
      const r = await api.bookContent(b.path);
      setReader({ book: b, body: r.body });
    } catch (e) { alert(String(e)); }
  }

  async function createBook() {
    if (!nf.title.trim()) { setError('书名必填'); return; }
    try {
      await api.createBook({
        title: nf.title.trim(),
        author: nf.author.trim() || undefined,
        totalPage: parseInt(nf.totalPage, 10) || 0,
        status: nf.status,
      });
      setAdding(false);
      setNf({ title: '', author: '', totalPage: '', status: '想读' });
      setError('');
      reload();
    } catch (e) { setError(String(e)); }
  }

  if (error && !data) return <div className="panel-empty">{error}</div>;
  if (!data) return <div className="panel-empty">读取中…</div>;

  const c = data.counts;

  // ── 阅读器视图 ──
  if (reader) {
    const b = reader.book;
    return (
      <div className="bs-reader">
        <div className="bs-reader-head">
          <Button type="button" size="xs" variant="outline" onClick={() => setReader(null)}>← 书架</Button>
          <span className="bs-reader-title">{b.title}</span>
        </div>
        <div className="bs-reader-meta">
          {[b.author || '—', b.totalPage ? b.totalPage + ' 页' : null,
            b.currentPage + ' / ' + (b.totalPage || '?') + ' 页', b.status].filter(Boolean).join(' · ')}
        </div>
        <div className="bs-reader-body md-body">
          <Markdown remarkPlugins={[remarkGfm]}>{reader.body}</Markdown>
        </div>
        {editing === b.path ? (
          <div className="bs-edit bs-reader-foot">
            <span className="bs-meta">读到第几页了？（读满总页数就变「已读完」）</span>
            <input
              className="bs-edit-input" autoFocus type="number" value={page}
              onChange={(e) => setPage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && updateProgress(b)}
            />
            <Button type="button" size="xs" onClick={() => updateProgress(b)}>更新</Button>
          </div>
        ) : (
          <div className="bs-reader-foot">
            <Button
              type="button"
              size="xs"
              onClick={() => { setEditing(b.path); setPage(String(b.currentPage || 0)); }}
            >
              更新进度
            </Button>
          </div>
        )}
      </div>
    );
  }

  // ── 书架视图 ──
  // 顶部计数即 tab，点击只看对应组（filter 在组件顶部声明）
  const showGroup = (key: 'reading' | 'want' | 'done') => filter === '' || filter === key;

  return (
    <div className="bs-wrap">
      <div className="bs-counts">
        <button className={'bs-tab' + (filter === '' ? ' active' : '')} onClick={() => setFilter('')}>
          📊 总计 {c.total}
        </button>
        <button className={'bs-tab' + (filter === 'reading' ? ' active' : '')} onClick={() => setFilter('reading')}>
          📖 在读 {c.reading}
        </button>
        <button className={'bs-tab' + (filter === 'want' ? ' active' : '')} onClick={() => setFilter('want')}>
          📋 想读 {c.want}
        </button>
        <button className={'bs-tab' + (filter === 'done' ? ' active' : '')} onClick={() => setFilter('done')}>
          ✅ 已读完 {c.done}
        </button>
        <Button type="button" size="xs" variant="outline" className="ml-auto" onClick={() => setAdding(!adding)}>
          ＋ 加一本
        </Button>
      </div>
      {error && <div className="login-error">{error}</div>}
      {c.total === 0 && !adding && <div className="panel-empty">书架空空——点「＋ 加一本」添第一本</div>}

      {adding && (
        <div className="bs-add">
          <input className="bs-add-input grow" placeholder="书名 *" value={nf.title}
                 onChange={(e) => setNf({ ...nf, title: e.target.value })} />
          <input className="bs-add-input" placeholder="作者" value={nf.author}
                 onChange={(e) => setNf({ ...nf, author: e.target.value })} />
          <input className="bs-add-input" placeholder="总页数" type="number" value={nf.totalPage}
                 onChange={(e) => setNf({ ...nf, totalPage: e.target.value })} />
          <select className="bs-add-input" value={nf.status}
                  onChange={(e) => setNf({ ...nf, status: e.target.value })}>
            <option>想读</option><option>在读</option><option>已读完</option>
          </select>
          <Button type="button" size="xs" onClick={createBook}>入架</Button>
          <Button type="button" size="xs" variant="outline" onClick={() => setAdding(false)}>取消</Button>
        </div>
      )}

      {showGroup('reading') && (
        <Group title="📖 在读" books={data.groups.reading} cls="reading"
               {...{ editing, page, setPage, updateProgress, setEditing, openBook }} />
      )}
      {showGroup('want') && (
        <Group title="📋 想读" books={data.groups.want}
               {...{ editing, page, setPage, updateProgress, setEditing, openBook }} />
      )}
      {showGroup('done') && (
        <Group title="✅ 已读完" books={data.groups.done} cls="done"
               {...{ editing, page, setPage, updateProgress, setEditing, openBook }} />
      )}
      {filter === '' && data.groups.other.length > 0 && (
        <Group title="📦 其它状态" books={data.groups.other}
               {...{ editing, page, setPage, updateProgress, setEditing, openBook }} />
      )}
    </div>
  );
}

function Group({ title, books, cls, editing, page, setPage, updateProgress, setEditing, openBook }: {
  title: string;
  books: Book[];
  cls?: string;
  editing: string;
  page: string;
  setPage: (v: string) => void;
  updateProgress: (b: Book) => void;
  setEditing: (v: string) => void;
  openBook: (b: Book) => void;
}) {
  if (!books.length) return null;
  return (
    <>
      <div className={'bs-h ' + (cls || '')}>{title}（{books.length}）</div>
      {books.map((b) => (
        <div key={b.path} className="bs-book" onClick={() => openBook(b)}>
          {b.cover && /^https?:/.test(b.cover) && (
            <img className="bs-cover" src={b.cover} alt={b.title} loading="lazy" />
          )}
          <div className="bs-main">
            <div className="bs-title">{b.title}</div>
            <div className="bs-meta">
              {[b.author || '—', b.totalPage ? b.totalPage + ' 页' : null, b.startDate, b.status]
                .filter(Boolean).join(' · ')}
            </div>
            {b.totalPage > 0 && (
              <>
                <div className="bs-bar">{bar(b)}</div>
                <div className="bs-page">{b.currentPage} / {b.totalPage} 页</div>
              </>
            )}
          </div>
          {editing === b.path ? (
            <div className="bs-edit" onClick={(e) => e.stopPropagation()}>
              <input
                className="bs-edit-input" autoFocus type="number" value={page} placeholder="页码"
                onChange={(e) => setPage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && updateProgress(b)}
              />
              <Button type="button" size="xs" onClick={() => updateProgress(b)}>存</Button>
            </div>
          ) : (
            <div className="bs-side" onClick={(e) => e.stopPropagation()}>
              <Button type="button" size="xs" variant="outline" onClick={() => openBook(b)}>
                {b.currentPage > 0 ? '继续' : '开始'}
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => { setEditing(b.path); setPage(String(b.currentPage || 0)); }}
              >
                更新进度
              </Button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

function bar(b: Book): string {
  const pct = b.totalPage <= 0 ? 0 : Math.min(100, Math.round(b.currentPage * 100 / b.totalPage));
  const n = Math.round(pct / 10);
  return '🟩'.repeat(n) + '⬜'.repeat(10 - n) + '  ' + pct + '%';
}
