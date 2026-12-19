import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../../services/api';

/**
 * 通用 Markdown 面板——identity / memory / indexmap 的共同底座。
 * 拉场景记忆目录下的指定文件渲染；§〇 小节置顶高亮。
 *
 * 高亮不往 Markdown 里注 HTML（react-markdown 不渲染原始 HTML，
 * 注进去会被当纯文本露出来——踩过的坑），而是把内容拆成三段分别渲染，
 * 高亮段用 React 的 div.md-hot 包裹。
 */
export default function MarkdownPanel({
  sceneId,
  fileName,
  promoteSection,
}: {
  sceneId: string;
  fileName: string;
  promoteSection?: string;   // 如 "§〇"，命中时该小节排到最前
}) {
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setError('');
    api.sceneFile(sceneId, fileName)
      .then((r) => { if (alive) setContent(r.content); })
      .catch((e) => { if (alive) setError(String(e)); });
    return () => { alive = false; };
  }, [sceneId, fileName]);

  if (error) return <div className="panel-empty">读不到 {fileName}（可能尚未创建）</div>;

  const { head, hot, rest } = splitSections(stripHtmlComments(content), promoteSection);

  return (
    <div className="md-body">
      {head.trim() && <Markdown remarkPlugins={[remarkGfm]}>{head}</Markdown>}
      {hot.trim() && (
        <div className="md-hot">
          <Markdown remarkPlugins={[remarkGfm]}>{hot}</Markdown>
        </div>
      )}
      {rest.trim() && <Markdown remarkPlugins={[remarkGfm]}>{rest}</Markdown>}
    </div>
  );
}

/** 把指定小节（到下一个 ## 为止）拆出来置顶。 */
function splitSections(
  md: string,
  section?: string,
): { head: string; hot: string; rest: string } {
  if (!section || !md.includes('## ' + section)) {
    return { head: md, hot: '', rest: '' };
  }
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l.startsWith('## ' + section));
  if (start < 0) return { head: md, hot: '', rest: '' };
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith('## ')) { end = i; break; }
  }
  return {
    head: lines.slice(0, start).join('\n'),
    hot: lines.slice(start, end).join('\n'),
    rest: lines.slice(end).join('\n'),
  };
}

/** 记忆文件里的 HTML 注释（如旧系统的 auto:xxx 写回标记）是给人看源码的，渲染层隐藏。 */
function stripHtmlComments(s: string): string {
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n');
}
