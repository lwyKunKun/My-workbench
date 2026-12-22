import { adminRequest } from './client';
import { requestTable } from './system';

export type MindMap = {
  id?: number;
  title: string;
  summary?: string;
  tags?: string;
  mapData?: string;
  nodeCount?: number;
  syncRag?: string;
  sortOrder?: number;
  createBy?: string;
  createTime?: string;
  updateTime?: string;
};

export function listMindMap(params?: {
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}) {
  return requestTable<MindMap>('/mindmap/list', params);
}

export function getMindMap(id: number) {
  return adminRequest<MindMap>(`/mindmap/${id}`);
}

export function addMindMap(data: Partial<MindMap>) {
  return adminRequest<MindMap>('/mindmap', { method: 'POST', body: JSON.stringify(data) });
}

export function updateMindMap(data: Partial<MindMap>) {
  return adminRequest<MindMap>('/mindmap', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteMindMap(ids: number[]) {
  return adminRequest<void>(`/mindmap/${ids.join(',')}`, { method: 'DELETE' });
}

/** 新建导图默认数据：单根节点 + 左右分布（对齐 personal-work lib.ts） */
export function defaultMindMapData(topic = '中心主题'): string {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `root-${Date.now()}`;
  return JSON.stringify({
    nodeData: { id, topic, children: [] },
    direction: 2,
  });
}

/** map_data → Markdown 大纲（导出用） */
export function mapDataToOutline(mapData?: string): string {
  if (!mapData) return '';
  try {
    const data = JSON.parse(mapData) as { nodeData?: Node };
    const lines: string[] = [];
    const walk = (node: Node | undefined, depth: number) => {
      if (!node) return;
      lines.push(`${'  '.repeat(depth)}- ${node.topic ?? ''}`);
      (node.children ?? []).forEach((c) => walk(c, depth + 1));
    };
    walk(data.nodeData, 0);
    return lines.join('\n');
  } catch {
    return '';
  }
}

type Node = { topic?: string; children?: Node[] };
