import type { MdNode } from './markdown-citations'
import { sanitizeNoteLinkTitle } from './note-links'

/**
 * remark 插件:把正文文本节点中的 [[note:{id}|{title}]] 转成站内链接节点。
 * 链接使用安全的 hash 地址(#pw-note-{id}),交给 MarkdownViewer 的 a 组件渲染为笔记标签;
 * 代码块、行内代码与已有链接内部不做替换。
 */

export const NOTE_LINK_HREF_PREFIX = '#pw-note-'

function newPattern() {
  return /\[\[note:(\d+)\|([^\]\r\n]*)\]\]/g
}

export function noteLinkHref(noteId: number): string {
  return `${NOTE_LINK_HREF_PREFIX}${noteId}`
}

export function parseNoteLinkHref(href?: string | null): number | null {
  if (!href || !href.startsWith(NOTE_LINK_HREF_PREFIX)) return null
  const raw = href.slice(NOTE_LINK_HREF_PREFIX.length)
  if (!/^[1-9]\d*$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : null
}

export function createNoteLinkTransformer() {
  return (tree: MdNode) => {
    visit(tree)
  }

  function visit(node: MdNode) {
    if (!node.children?.length) return
    if (
      node.type === 'link' ||
      node.type === 'linkReference' ||
      node.type === 'code' ||
      node.type === 'inlineCode'
    ) {
      return
    }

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
    const pattern = newPattern()
    let lastIndex = 0
    let match = pattern.exec(value)
    while (match) {
      const noteId = Number(match[1])
      if (Number.isSafeInteger(noteId) && noteId > 0) {
        if (match.index > lastIndex) {
          parts.push({
            type: 'text',
            value: value.slice(lastIndex, match.index),
          })
        }
        parts.push({
          type: 'link',
          url: noteLinkHref(noteId),
          children: [
            {
              type: 'text',
              value: sanitizeNoteLinkTitle(match[2]),
            },
          ],
        })
        lastIndex = match.index + match[0].length
      }
      match = pattern.exec(value)
    }
    if (parts.length === 0) return [{ type: 'text', value }]
    if (lastIndex < value.length) {
      parts.push({ type: 'text', value: value.slice(lastIndex) })
    }
    return parts
  }
}

/** remark 插件:react-markdown 会调用插件本身,并取它返回的 transformer */
export function remarkNoteLinks() {
  return () => createNoteLinkTransformer()
}
