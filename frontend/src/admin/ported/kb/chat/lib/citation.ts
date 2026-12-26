import type { KbCitation } from '@/admin/pw-api/types'

export type CitationMode = 'semantic' | 'keyword' | 'hybrid'

/** 检索分支:语义、关键词或两路融合 */
export function getCitationMode(citation: KbCitation): CitationMode | null {
  if (citation.hitSemantic && citation.hitKeyword) return 'hybrid'
  if (citation.hitSemantic) return 'semantic'
  if (citation.hitKeyword) return 'keyword'
  return null
}

export const citationModeLabel: Record<CitationMode, string> = {
  semantic: '语义',
  keyword: '关键词',
  hybrid: '混合',
}

/** RRF 融合分数保留 4 位小数,缺失时返回 null */
export function formatRrfScore(score?: number): string | null {
  if (typeof score !== 'number' || Number.isNaN(score)) return null
  return `RRF ${score.toFixed(4)}`
}

/** 引用来源摘要:文档名 + 切片序号 + RRF 分数 */
export function formatCitationSummary(citation: KbCitation): string {
  const title = citation.documentTitle || '未命名文档'
  const document =
    citation.chunkNo !== undefined && citation.chunkNo !== ''
      ? `${title} #${citation.chunkNo}`
      : title
  const score = formatRrfScore(citation.score)
  return score ? `${document} · ${score}` : document
}
