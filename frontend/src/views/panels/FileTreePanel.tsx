import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../../services/api';
import type { FileNode } from '../../types/api';

/**
 * 文件树面板——场景记忆目录浏览 + 点击预览（文本/Markdown 直渲）。
 */
export default function FileTreePanel({ sceneId }: { sceneId: string }) {
  const [root, setRoot] = useState<FileNode | null>(null);
  const [error, setError] = useState('');
  const [openPath, setOpenPath] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => {
    let alive = true;
    setError('');
    setRoot(null);
    setOpenPath('');
    setPreview('');
    api.fsTree(sceneId)
      .then((r) => { if (alive) setRoot(r.root); })
      .catch((e) => { if (alive) setError(String(e)); });
    return () => { alive = false; };
  }, [sceneId]);

  function open(node: FileNode) {
    if (node.dir) return;
    setOpenPath(node.path);
    api.sceneFile(sceneId, node.path)
      .then((r) => setPreview(r.content))
      .catch(() => setPreview('（读不到：可能是二进制文件）'));
  }

  if (error) return <div className="panel-empty">记忆目录读不到</div>;
  if (!root) return <div className="panel-empty">加载中…</div>;

  return (
    <div className="ft-wrap">
      <div className="ft-tree">
        <TreeNode node={root} depth={0} onOpen={open} openPath={openPath} />
      </div>
      {preview && (
        <div className="ft-preview md-body">
          <Markdown remarkPlugins={[remarkGfm]}>{preview}</Markdown>
        </div>
      )}
    </div>
  );
}

function TreeNode({
  node, depth, onOpen, openPath,
}: {
  node: FileNode;
  depth: number;
  onOpen: (n: FileNode) => void;
  openPath: string;
}) {
  const [expanded, setExpanded] = useState(depth < 1);
  return (
    <div>
      <button
        className={'ft-item' + (node.path === openPath ? ' active' : '')}
        style={{ paddingLeft: 6 + depth * 12 }}
        onClick={() => (node.dir ? setExpanded(!expanded) : onOpen(node))}
      >
        <span className="ft-icon">{node.dir ? (expanded ? '📂' : '📁') : extIcon(node.name)}</span>
        <span className="ft-name">{node.name}</span>
      </button>
      {node.dir && expanded && node.children?.map((c) => (
        <TreeNode key={c.path} node={c} depth={depth + 1} onOpen={onOpen} openPath={openPath} />
      ))}
    </div>
  );
}

function extIcon(name: string): string {
  if (name.endsWith('.md')) return '📝';
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return '🖼️';
  if (name.endsWith('.pdf')) return '📕';
  if (name.endsWith('.json')) return '🗂️';
  return '📄';
}
