/**
 * 逗号分隔标签的拆分/合并/规范化。
 */

/** 拆分逗号分隔标签(trim + 去空) */
export function splitTags(tags?: string): string[] {
  if (!tags) return []
  return tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

/** 合并标签数组为逗号分隔字符串 */
export function joinTags(tags: string[]): string {
  return tags.join(',')
}

/** 规范化用户输入的标签:trim、去空、去重(保留顺序) */
export function normalizeTags(tags?: string): string {
  return joinTags([...new Set(splitTags(tags))])
}
