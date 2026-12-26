import type { MindElixirData } from 'mind-elixir'
import { splitTags } from '@/admin/pw-lib/tags'

export interface MindMapOutlineMeta {
  summary?: string
  tags?: string
}

/**
 * 思维导图 Markdown 大纲(前后端同一规则):
 * 深度 1-3 为 # / ## / ###;深度 >=4 为缩进无序列表(每层 2 空格);
 * 摘要与标签以块引用放在标题树之前。
 */
export function buildMindMapMarkdown(
  data: MindElixirData,
  meta: MindMapOutlineMeta = {}
): string {
  const lines: string[] = []
  const summary = oneLine(meta.summary ?? '')
  if (summary) lines.push(`> ${summary}`)
  const tagLine = buildTagLine(meta.tags)
  if (tagLine) lines.push(`> 标签: ${tagLine}`)
  if (lines.length > 0) lines.push('')

  appendNode(lines, data.nodeData, 1)
  return lines.join('\n').trim()
}

/** 递归统计节点数(含根节点) */
export function countMindMapNodes(data: MindElixirData | null): number {
  if (!data?.nodeData) return 0
  return count(data.nodeData)
}

/** 保存前清理主题/紧凑模式等展示态字段,保留 direction 与节点树 */
export function sanitizeMindMapData(data: MindElixirData): MindElixirData {
  const clone = JSON.parse(JSON.stringify(data)) as MindElixirData
  delete clone.theme
  delete clone.compact
  return clone
}

function appendNode(
  lines: string[],
  node: MindElixirData['nodeData'],
  depth: number
) {
  const topic = oneLine(node.topic ?? '')
  if (topic) {
    if (depth <= 3) {
      lines.push(`${'#'.repeat(depth)} ${topic}`)
    } else {
      lines.push(`${'  '.repeat(depth - 4)}- ${topic}`)
    }
  }
  node.children?.forEach((child) => appendNode(lines, child, depth + 1))
}

function buildTagLine(tags?: string): string {
  const normalized = [...new Set(splitTags(tags))]
  return normalized
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
    .join(' ')
}

function oneLine(text: string): string {
  return text.replace(/[\r\n\t]+/g, ' ').trim()
}

function count(node: MindElixirData['nodeData']): number {
  let total = 1
  node.children?.forEach((child) => {
    total += count(child)
  })
  return total
}
