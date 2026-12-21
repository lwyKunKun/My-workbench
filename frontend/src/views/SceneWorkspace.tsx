import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { Panel, Scene } from '../types/api';
import { PanelRenderer } from './panels/PanelRegistry';

/**
 * 场景工作区：场景头 + 面板网格。
 * ▲ 展开：占满左侧栏右侧整块主区（藏场景头、去 padding），▼ 还原。
 */
export default function SceneWorkspace({ scene }: { scene: Scene }) {
  const [panels, setPanels] = useState<Panel[]>([]);
  const [error, setError] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const enteredRef = useRef('');

  useEffect(() => {
    let alive = true;
    setError('');
    setPanels([]);
    setExpandedKey(null);
    api.panels(scene.id)
      .then((list) => { if (alive) setPanels(list); })
      .catch((e) => { if (alive) setError(String(e)); });
    if (enteredRef.current !== scene.id) {
      enteredRef.current = scene.id;
      api.enterScene(scene.id).catch(() => { /* 留痕失败不打扰 */ });
    }
    return () => { alive = false; };
  }, [scene.id]);

  const expanded = !!expandedKey;

  return (
    <div className={'workspace' + (expanded ? ' is-expanded' : '')}>
      {!expanded && (
        <header className="scene-head">
          <span className="scene-icon">{scene.icon}</span>
          <div>
            <h1 className="scene-title">{scene.name}</h1>
            <p className="scene-duty">{scene.duty}</p>
          </div>
          {scene.skills?.length > 0 && (
            <div className="scene-skills">
              {scene.skills.map((k) => <span key={k} className="skill-chip">{k}</span>)}
            </div>
          )}
        </header>
      )}
      {error && <div className="grid-empty">面板加载失败：{error}</div>}
      {!error && panels.length === 0 && (
        <div className="grid-empty">这个场景还没有面板（panels 表为空）</div>
      )}
      {panels.length > 0 && (
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${scene.cols}, minmax(0, 1fr))`,
            gridAutoRows: expanded ? 'minmax(0, 1fr)' : 'min-content',
            alignItems: 'stretch',
          }}
        >
          {panels
            .filter((p) => !expandedKey || expandedKey === (p.panelKey || String(p.id)))
            .map((p) => {
              const key = p.panelKey || String(p.id);
              const isExp = expandedKey === key;
              return (
                <section
                  key={key}
                  className={'panel-card' + (isExp ? ' expanded' : '')}
                  style={{
                    gridColumn: isExp
                      ? '1 / -1'
                      : (p.col ? `${p.col} / span ${p.w || 1}` : `span ${p.w || 2}`),
                  }}
                >
                  <header className="panel-head">
                    <span className="panel-title">{p.title}</span>
                    {p.sub && <span className="panel-sub">{p.sub}</span>}
                    <button
                      type="button"
                      className="panel-detail-btn"
                      title={isExp ? '还原' : '全屏（占满右侧）'}
                      aria-label={isExp ? '还原面板' : '全屏展开面板'}
                      onClick={() => setExpandedKey(isExp ? null : key)}
                    >{isExp ? '▼' : '▲'}</button>
                  </header>
                  <div className={'panel-body' + (isExp ? ' expanded' : '')}>
                    <PanelRenderer panel={p} sceneId={scene.id} expanded={isExp} />
                  </div>
                </section>
              );
            })}
        </div>
      )}
    </div>
  );
}
