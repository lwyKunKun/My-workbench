import { useCallback, useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { onMemoryChanged } from '../../lib/wbEvents';
import { api } from '../../services/api';

interface Section {
  title: string;   // 如 "§〇 当前交接"
  body: string;
}

/**
 * 项目信息面板（tab 卡片）：按 ## 小节拆分（§〇 当前交接 / §一 场景清单 / §二 资产路径…），
 * 序言（# 标题 + 引用说明）固定在 tab 上方；默认选中第一个小节。
 */
export default function ProjectInfoPanel({ sceneId }: { sceneId: string }) {
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);

  const reload = useCallback(() => {
    setError('');
    return api.sceneFile(sceneId, '项目信息.md')
      .then((r) => setContent(r.content))
      .catch((e) => setError(String(e)));
  }, [sceneId]);

  useEffect(() => {
    setActive(0);
    reload().catch(() => {});
  }, [sceneId, reload]);

  // Chat 里 refreshHandoff / 写项目信息.md 后自动刷本面板
  useEffect(() => {
    return onMemoryChanged((d) => {
      if (d.sceneId !== sceneId) return;
      const p = d.path || '';
      if (!p || p.includes('项目信息') || p.endsWith('/项目信息.md')) {
        reload();
      }
    });
  }, [sceneId, reload]);

  const { intro, sections } = useMemo(() => parseSections(stripHtmlComments(content)), [content]);

  if (error) return <div className="panel-empty">读不到 项目信息.md（可能尚未创建）</div>;
  if (!content) return <div className="panel-empty">加载中…</div>;

  return (
    <div className="pit-wrap">
      {intro.trim() && (
        <div className="pit-intro">
          <Markdown remarkPlugins={[remarkGfm]}>{intro}</Markdown>
        </div>
      )}
      {sections.length > 0 && (
        <>
          <div className="pit-tabs">
            {sections.map((s, i) => (
              <button
                key={s.title}
                className={'pit-tab' + (i === active ? ' active' : '')}
                onClick={() => setActive(i)}
              >
                {s.title}
              </button>
            ))}
          </div>
          <div className="md-body pit-body">
            <Markdown remarkPlugins={[remarkGfm]}>{sections[active]?.body ?? ''}</Markdown>
          </div>
        </>
      )}
      {sections.length === 0 && (
        <div className="md-body">
          <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
        </div>
      )}
    </div>
  );
}

/** 按 ## 小节拆分；第一个 ## 之前的内容作为序言。 */
function parseSections(md: string): { intro: string; sections: Section[] } {
  const lines = md.split('\n');
  const sections: Section[] = [];
  let intro: string[] = [];
  let cur: { title: string; body: string[] } | null = null;
  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (cur) sections.push({ title: cur.title, body: cur.body.join('\n') });
      cur = { title: line.slice(3).trim(), body: [] };
    } else if (cur) {
      cur.body.push(line);
    } else {
      intro.push(line);
    }
  }
  if (cur) sections.push({ title: cur.title, body: cur.body.join('\n') });
  return { intro: intro.join('\n'), sections };
}

/** 记忆文件里的 HTML 注释（旧系统 auto:xxx 标记）渲染层隐藏。 */
function stripHtmlComments(s: string): string {
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n');
}
