import type { KnowledgeGraph, KnowledgeNode } from './types';
import { adminRequest } from '../client';

/** 知识图谱元信息 */

/** 图谱节点（MAIN 根 / BRANCH 邻接树） */

export function listGraphs() {
  return adminRequest<KnowledgeGraph[]>('/graphs');
}

export function getGraph(graphId: number) {
  return adminRequest<{ id: number; title: string; description: string; nodes: KnowledgeNode[] }>(
    `/graphs/${graphId}`
  );
}

export function addGraph(data: Partial<KnowledgeGraph>) {
  return adminRequest<KnowledgeGraph>('/graphs', { method: 'POST', body: JSON.stringify(data) });
}

export function updateGraph(graphId: number, data: Partial<KnowledgeGraph>) {
  return adminRequest<void>(`/graphs/${graphId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteGraph(graphId: number) {
  return adminRequest<void>(`/graphs/${graphId}`, { method: 'DELETE' });
}

export function addGraphNode(graphId: number, data: Partial<KnowledgeNode>) {
  return adminRequest<KnowledgeNode>(`/graphs/${graphId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateGraphNode(graphId: number, nodeId: number, data: Partial<KnowledgeNode>) {
  return adminRequest<KnowledgeNode>(`/graphs/${graphId}/nodes/${nodeId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function deleteGraphNode(graphId: number, nodeId: number) {
  return adminRequest<void>(`/graphs/${graphId}/nodes/${nodeId}`, { method: 'DELETE' });
}

/** AI 单轮生成图谱草案（graph_plan 绑定模型） */
export function generateGraphPlan(graphId: number, topic?: string, requirement?: string) {
  return adminRequest<KnowledgeGraph>(`/graphs/${graphId}/plan`, {
    method: 'POST',
    body: JSON.stringify({ topic, requirement }),
  });
}

export * from './types';
