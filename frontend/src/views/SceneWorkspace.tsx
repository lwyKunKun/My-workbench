import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { Panel, Scene } from '../types/api';
import { PanelRenderer } from './panels/PanelRegistry';

/**
 * 场景工作区：场景头（技能胶囊）+ 面板网格。
 * 每块面板头部有 ▲/▼ 按钮：原地展开占满整行+放开高度（非弹窗），再点还原。
 * 进入场景时上报留痕。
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

  return (
    <>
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
      {error && <div className="grid-empty">面板加载失败：{error}</div>}
      {!error && panels.length === 0 && (
        <div className="grid-empty">这个场景还没有面板（panels 表为空）</div>
      )}
      {panels.length > 0 && (
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${scene.cols}, minmax(0, 1fr))`,
            gridAutoRows: 'min-content',
            alignItems: 'stretch',   // 同排等高：内容少的面板也撑满到同高（body 限高内部滚动）
          }}
        >
          {panels
            .filter((p) => !expandedKey || expandedKey === (p.panelKey || String(p.id)))
            .map((p) => {
            const key = p.panelKey || String(p.id);
            const expanded = expandedKey === key;
            return (
              <section
                key={key}
                className={'panel-card' + (expanded ? ' expanded' : '')}
                style={{
                  gridColumn: expanded
                    ? 'auto'
                    : (p.col ? `${p.col} / span ${p.w || 1}` : `span ${p.w || 2}`),
                }}
              >
                <header className="panel-head">
                  <span className="panel-title">{p.title}</span>
                  {p.sub && <span className="panel-sub">{p.sub}</span>}
                  <button
                    className="panel-detail-btn"
                    title={expanded ? '还原' : '展开'}
                    onClick={() => setExpandedKey(expanded ? null : key)}
                  >{expanded ? '▼' : '▲'}</button>
                </header>
                {/* 展开时高度放开（占满视口）；平时限高 330 内部滚动 */}
                <div className={'panel-body' + (expanded ? ' expanded' : '')}>
                  <PanelRenderer panel={p} sceneId={scene.id} expanded={expanded} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
