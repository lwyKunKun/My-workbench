/**
 * 极简 mdast 节点(只依赖 react-markdown 的 remark 管道,不额外引依赖)。
 * 将正文文本节点中的 [n] 转成 #citation-n 锚点,交给 MarkdownViewer 的
 * a 组件渲染为可悬浮预览的引用角标;代码、行内代码和链接内部不做替换。
 */
export interface MdNode {
  type: string
  value?: string
  url?: string
  children?: MdNode[]
  data?: Record<string, unknown>
}

const CITATION_PATTERN = /\[(\d{1,3})\]/g

/**
 * 生成真正执行转换的 transformer(供测试或自定义管道直接使用),
 * 仅转换 1..citationCount 范围内的角标。
 */
export function createCitationTransformer(citationCount: number) {
  return (tree: MdNode) => {
    if (citationCount <= 0) return
    visit(tree)
  }

  function visit(node: MdNode) {
    if (!node.children?.length) return
    // 不在链接内部再嵌套链接,避免非法 mdast
    if (node.type === 'link') return

    const nextChildren: MdNode[] = []
    for (const child of node.children) {
      if (child.type === 'text' && child.value) {
        nextChildren.push(...splitText(child.value))
      } else {
        visit(child)
        nextChildren.push(child)
      }
    }
    node.children = nextChildren
  }

  function splitText(value: string): MdNode[] {
    const parts: MdNode[] = []
    let lastIndex = 0
    CITATION_PATTERN.lastIndex = 0
    let match = CITATION_PATTERN.exec(value)
    while (match) {
      const index = Number(match[1])
      if (index >= 1 && index <= citationCount) {
        if (match.index > lastIndex) {
          parts.push({
            type: 'text',
            value: value.slice(lastIndex, match.index),
          })
        }
        parts.push({
          type: 'link',
          url: `#citation-${index}`,
          children: [{ type: 'text', value: match[0] }],
        })
        lastIndex = match.index + match[0].length
      }
      match = CITATION_PATTERN.exec(value)
    }
    if (parts.length === 0) return [{ type: 'text', value }]
    if (lastIndex < value.length) {
      parts.push({ type: 'text', value: value.slice(lastIndex) })
    }
    return parts
  }
}

/** remark 插件:react-markdown 会调用插件本身,并取它返回的 transformer */
export function remarkCitations(citationCount: number) {
  return () => createCitationTransformer(citationCount)
}

/** 供测试使用:提取文本中的有效引用序号 */
export function extractCitationIndexes(
  value: string,
  citationCount: number
): number[] {
  const indexes: number[] = []
  CITATION_PATTERN.lastIndex = 0
  let match = CITATION_PATTERN.exec(value)
  while (match) {
    const index = Number(match[1])
    if (index >= 1 && index <= citationCount) indexes.push(index)
    match = CITATION_PATTERN.exec(value)
  }
  return indexes
}
