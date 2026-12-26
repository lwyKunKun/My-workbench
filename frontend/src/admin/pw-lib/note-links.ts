/**
 * 笔记双链语法工具:[[note:{noteId}|{noteTitle}]]
 * 与后端 NoteLinkParser 保持同一语法;标题允许包含竖线,但不能包含右方括号或换行。
 */

export interface ParsedNoteLink {
  start: number
  end: number
  noteId: number
  title: string
  raw: string
}

export interface NoteLinkTrigger {
  /** 触发用 `[[` 的起始下标 */
  start: number
  /** 当前光标下标(替换范围的结束位置) */
  end: number
  /** `[[` 之后到光标之间的搜索关键词 */
  query: string
}

function newNoteLinkPattern() {
  return /\[\[note:(\d+)\|([^\]\r\n]*)\]\]/g
}

/** 光标是否位于围栏代码块或行内代码中 */
export function isCaretInsideMarkdownCode(text: string, caret: number): boolean {
  const before = text.slice(0, caret)
  const fences = before.match(/(^|\n)[ \t]*(?:```|~~~)/g)
  if (fences && fences.length % 2 === 1) return true
  const line = before.slice(before.lastIndexOf('\n') + 1)
  const ticks = (line.match(/`/g) ?? []).length
  return ticks % 2 === 1
}

/**
 * 检测光标前未闭合的 `[[` 触发。
 * 已出现右方括号、换行或处于代码区时返回 null。
 */
export function detectNoteLinkTrigger(
  text: string,
  caret: number
): NoteLinkTrigger | null {
  if (caret < 0 || caret > text.length) return null
  if (isCaretInsideMarkdownCode(text, caret)) return null
  const before = text.slice(0, caret)
  const start = before.lastIndexOf('[[')
  if (start < 0) return null
  const query = before.slice(start + 2)
  if (query.includes('\n') || query.includes('\r') || query.includes(']')) {
    return null
  }
  return { start, end: caret, query }
}

export function parseNoteLinks(content: string): ParsedNoteLink[] {
  if (!content) return []
  const pattern = newNoteLinkPattern()
  const result: ParsedNoteLink[] = []
  let match = pattern.exec(content)
  while (match) {
    const noteId = Number(match[1])
    if (Number.isSafeInteger(noteId) && noteId > 0) {
      result.push({
        start: match.index,
        end: match.index + match[0].length,
        noteId,
        title: match[2].trim(),
        raw: match[0],
      })
    }
    match = pattern.exec(content)
  }
  return result
}

/** 提取正文引用的笔记 id(去重、保持出现顺序) */
export function extractNoteLinkIds(content: string): number[] {
  const seen = new Set<number>()
  const ids: number[] = []
  for (const link of parseNoteLinks(content)) {
    if (seen.has(link.noteId)) continue
    seen.add(link.noteId)
    ids.push(link.noteId)
  }
  return ids
}

export function sanitizeNoteLinkTitle(title?: string | null): string {
  const cleaned = (title ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || '未命名笔记'
}

export function formatNoteLink(noteId: number, title?: string | null): string {
  return `[[note:${noteId}|${sanitizeNoteLinkTitle(title)}]]`
}
