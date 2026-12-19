import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { Idea } from '../../types/api';

/** 想法库面板：随手记、完成/放弃、删除（对齐旧 ideas 面板）。 */
export default function IdeasPanel() {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [draft, setDraft] = useState('');
  const [tags, setTags] = useState('');
  const [filter, setFilter] = useState('');

  const reload = useCallback(async () => {
    try {
      setIdeas(await api.ideas(filter || undefined));
    } catch { /* 静默 */ }
  }, [filter]);

  useEffect(() => { reload(); }, [reload]);

  async function add() {
    if (!draft.trim()) return;
    await api.addIdea(draft.trim(), tags.trim());
    setDraft('');
    setTags('');
    reload();
  }

  return (
    <div className="id-wrap">
      <div className="id-new">
        <input
          className="id-text"
          placeholder="记个想法…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <input
          className="id-tags"
          placeholder="标签"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="id-add" onClick={add}>记</button>
      </div>
      <div className="id-filter">
        {['', 'open', 'done', 'dropped'].map((f) => (
          <button
            key={f || 'all'}
            className={'id-f' + (filter === f ? ' active' : '')}
            onClick={() => setFilter(f)}
          >{f === '' ? '全部' : f === 'open' ? '待处理' : f === 'done' ? '已做' : '放弃'}</button>
        ))}
      </div>
      <div className="id-list">
        {ideas.map((i) => (
          <div key={i.id} className={'id-item ' + i.status}>
            <span className="id-num">#{i.id}</span>
            <span className="id-content">{i.text}</span>
            {i.tags && <span className="id-tag">{i.tags}</span>}
            <span className="id-acts">
              {i.status !== 'done' && (
                <button title="标为已做" onClick={async () => { await api.setIdeaStatus(i.id, 'done'); reload(); }}>✓</button>
              )}
              {i.status !== 'dropped' && (
                <button title="放弃" onClick={async () => { await api.setIdeaStatus(i.id, 'dropped'); reload(); }}>✕</button>
              )}
              <button title="删除" onClick={async () => { await api.deleteIdea(i.id); reload(); }}>🗑</button>
            </span>
          </div>
        ))}
        {ideas.length === 0 && <div className="panel-empty">空——有念头就记下来</div>}
      </div>
    </div>
  );
}
