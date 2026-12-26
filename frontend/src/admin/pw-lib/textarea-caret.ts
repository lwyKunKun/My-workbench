/**
 * 轻量 textarea 光标像素坐标计算(Mirror Div 方案)。
 * 返回坐标相对于 textarea 边框盒左上角,已扣除 textarea 的 scrollTop/scrollLeft。
 * 不依赖第三方库,用于把浮层精准锚定到光标位置。
 */

export interface TextareaCaretCoordinates {
  top: number
  left: number
  height: number
}

const MIRROR_PROPERTIES = [
  'direction',
  'box-sizing',
  'width',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-style',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'font-style',
  'font-variant',
  'font-weight',
  'font-stretch',
  'font-size',
  'font-size-adjust',
  'line-height',
  'font-family',
  'text-align',
  'text-transform',
  'text-indent',
  'text-decoration',
  'letter-spacing',
  'word-spacing',
  'tab-size',
] as const

export function getTextareaCaretCoordinates(
  textarea: HTMLTextAreaElement,
  position: number
): TextareaCaretCoordinates {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 0, left: 0, height: 0 }
  }

  const style = window.getComputedStyle(textarea)
  const mirror = document.createElement('div')
  mirror.setAttribute('aria-hidden', 'true')
  mirror.style.position = 'absolute'
  mirror.style.top = '0'
  mirror.style.left = '-9999px'
  mirror.style.visibility = 'hidden'
  mirror.style.pointerEvents = 'none'
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.wordWrap = 'break-word'
  mirror.style.overflow = 'hidden'

  for (const property of MIRROR_PROPERTIES) {
    const value = style.getPropertyValue(property)
    if (value) mirror.style.setProperty(property, value)
  }
  mirror.style.height = 'auto'
  mirror.style.width = style.width

  const clamped = Math.max(0, Math.min(position, textarea.value.length))
  mirror.textContent = textarea.value.slice(0, clamped)
  const marker = document.createElement('span')
  // 光标在末尾/换行后时也需要一个占位字符撑开行盒
  marker.textContent = textarea.value.slice(clamped) || '.'
  mirror.appendChild(marker)

  document.body.appendChild(mirror)
  try {
    const borderTop = Number.parseFloat(style.borderTopWidth) || 0
    const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0
    const lineHeight =
      Number.parseFloat(style.lineHeight) || marker.offsetHeight || 20
    return {
      top: marker.offsetTop + borderTop - textarea.scrollTop,
      left: marker.offsetLeft + borderLeft - textarea.scrollLeft,
      height: lineHeight,
    }
  } finally {
    mirror.remove()
  }
}
