import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { FileNode } from '../../types/api';

/** 索引面板（排版对齐旧工作台）：文件名 + 路径 + 大小的等宽列表（来自记忆目录树）。 */
export default function IndexmapPanel({ sceneId }: { sceneId: string }) {
  const [root, setRoot] = useState<FileNode | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setError('');
    api.fsTree(sceneId)
      .then((r) => { if (alive) setRoot(r.root); })
      .catch((e) => { if (alive) setError(String(e)); });
    return () => { alive = false; };
  }, [sceneId]);

  if (error) return <div className="panel-empty">索引读不到</div>;
  if (!root) return <div className="panel-empty">加载中…</div>;

  return (
    <div className="ix-wrap">
      <div className="ix-row ix-root">
        <span className="ix-name">{root.name}</span>
        <span className="ix-path">backend/memory/{sceneId}/</span>
        <span className="ix-size">{fmtSize(dirSize(root))}</span>
      </div>
      {flatten(root).map((f) => (
        <div key={f.path} className="ix-row">
          <span className="ix-name">{f.name}</span>
          <span className="ix-path">backend/memory/{sceneId}/{f.path}</span>
          <span className="ix-size">{fmtSize(f.size)}</span>
        </div>
      ))}
    </div>
  );
}

function flatten(n: FileNode): Array<{ name: string; path: string; size: number }> {
  const out: Array<{ name: string; path: string; size: number }> = [];
  const walk = (node: FileNode) => {
    if (!node.dir) out.push({ name: node.name, path: node.path, size: node.size });
    node.children?.forEach(walk);
  };
  n.children?.forEach(walk);
  return out;
}

function dirSize(n: FileNode): number {
  return (n.size || 0) + (n.children?.reduce((s, c) => s + dirSize(c), 0) || 0);
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'K';
  return (bytes / 1024 / 1024).toFixed(1) + 'M';
}
