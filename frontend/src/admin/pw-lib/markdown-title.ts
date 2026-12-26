/**
 * Markdown 文本 → 纯文本标题。
 * 用于「存为待办」等自动命名场景:剥离围栏代码(含未闭合)/行内代码/图片与链接语法/
 * 标题、引用与列表符号/强调与删除线标记/HTML 标签,压缩空白后截断。
 */

export function stripMarkdownTitle(markdown?: string | null, max = 60): string {
  if (!markdown) return ''
  let text = markdown
    // 围栏代码(先剥闭合块,再兜底剥未闭合块)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/~~~[\s\S]*$/g, ' ')
    // 行内代码
    .replace(/`([^`]*)`/g, '$1')
    // 图片 ![alt](url) → alt
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 链接 [text](url) → text
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1')
    // 标题 / 引用 / 无序与有序列表符号
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+/gm, '')
    .replace(/^[ \t]*\d+\.[ \t]+/gm, '')
    // 强调 / 删除线
    .replace(/(\*\*\*|\*\*|\*|__|~~)/g, '')
    // HTML 标签与表格分隔符
    .replace(/<[^>]+>/g, '')
    .replace(/\|/g, ' ')
  text = text.replace(/\s+/g, ' ').trim()
  return text.length > max ? text.slice(0, max) : text
}
