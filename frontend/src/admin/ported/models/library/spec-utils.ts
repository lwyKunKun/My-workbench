/** 解析模型尺寸白名单（逗号分隔，去空） */
export function splitSizes(sizes?: string): string[] {
  if (!sizes) return []
  return sizes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
