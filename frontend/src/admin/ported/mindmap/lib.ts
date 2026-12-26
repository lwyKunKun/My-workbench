import { formatDate } from '@/admin/pw-lib/format'

export type MindMapDirection = 0 | 1 | 2 | 3

/** 新建导图的默认数据:单根节点 + 左右分布 */
export function defaultMindMapData(topic = '中心主题'): string {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `root-${Date.now()}`
  return JSON.stringify({
    nodeData: { id, topic, children: [] },
    direction: 2,
  })
}

/** 从 map_data 中解析布局方向,非法/缺省回退到 SIDE */
export function parseMindMapDirection(raw?: string): MindMapDirection {
  if (!raw) return 2
  try {
    const direction = (JSON.parse(raw) as { direction?: number }).direction
    return direction === 0 || direction === 1 || direction === 3
      ? direction
      : 2
  } catch {
    return 2
  }
}

/** 列表/卡片时间:YYYY-MM-DD HH:mm */
export function formatMindMapTime(value?: string): string {
  if (!value) return '-'
  return formatDate(value).slice(0, 16)
}
