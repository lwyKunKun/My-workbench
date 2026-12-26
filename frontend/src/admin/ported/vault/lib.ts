/** 逗号分隔标签拆分(去空去重,兼容中英文逗号) */
export function splitTags(tags?: string | null): string[] {
  if (!tags) return []
  return Array.from(
    new Set(
      tags
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean)
    )
  )
}

/** 凭证脱敏展示:保留 sk- 类前缀,其余保留前 2 字符,补 8 个掩码点 */
export function maskCredential(value: string): string {
  if (!value) return ''
  const dash = value.slice(0, 4).indexOf('-')
  const prefix = dash > 0 ? value.slice(0, dash + 1) : value.slice(0, 2)
  return `${prefix}${'•'.repeat(8)}`
}
