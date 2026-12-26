import type { FlashNote, FlashNoteType } from '@/admin/pw-api/types'

export { ragStatusMeta } from '@/admin/pw-lib/rag-status'
export { splitTags } from '@/admin/pw-lib/tags'

/** 等宽时间戳:2026-12-11 09:47 */
export function formatFlashTime(createTime?: string): string {
  if (!createTime) return '--'
  return createTime.replace('T', ' ').slice(0, 16)
}

export function isFlashType(
  note?: Pick<FlashNote, 'noteType'> | null
): boolean {
  return (note?.noteType ?? 'FLASH') === 'FLASH'
}

export function typeLabel(noteType?: FlashNoteType): string {
  return noteType === 'NOTE' ? '笔记' : '闪念'
}

/** 纯十六进制颜色码(#FFF / #FFFFFF / #0C0C0E 等 3-8 位),不视为标签 */
export function isHexColorTag(tag: string): boolean {
  return /^[0-9a-fA-F]{3,8}$/.test(tag)
}

/** 光标是否位于围栏代码块或行内代码中(标签联想/提取时跳过) */
export function isCaretInsideCode(text: string, caret: number): boolean {
  const before = text.slice(0, caret)
  const fences = before.match(/(^|\n)[ \t]*(?:```|~~~)/g)
  if (fences && fences.length % 2 === 1) return true
  const line = before.slice(before.lastIndexOf('\n') + 1)
  const ticks = (line.match(/`/g) ?? []).length
  return ticks % 2 === 1
}

/**
 * 检测光标前正在输入的 #标签(与后端 FlashTags 规则一致):
 * 仅行首/空白后的 #,忽略代码块与纯十六进制色值;URL #fragment 因前置字符非空白天然排除。
 */
export function detectTagQuery(text: string, caret: number): string | null {
  if (isCaretInsideCode(text, caret)) return null
  const match = text.slice(0, caret).match(/(^|\s)#([\p{L}\p{N}_-]*)$/u)
  if (!match) return null
  const query = match[2]
  return isHexColorTag(query) ? null : query
}

/** 闪念卡片正文折叠阈值(px) */
export const CARD_COLLAPSE_HEIGHT = 320

/** 笔记卡片固定预览高度(px),超出部分渐隐遮罩,点击打开阅读弹窗 */
export const CARD_NOTE_PREVIEW_HEIGHT = 260
