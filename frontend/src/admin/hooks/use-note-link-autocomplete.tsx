import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { FileText, Link2, Loader2 } from 'lucide-react'
import { listFlashNoteOptions } from '@/admin/pw-api/flash'
import type { NoteOption } from '@/admin/pw-api/types'
import { detectNoteLinkTrigger, formatNoteLink } from '@/admin/pw-lib/note-links'
import { getTextareaCaretCoordinates } from '@/admin/pw-lib/textarea-caret'
import { cn } from '@/admin/pw-lib/utils'

interface TriggerState {
  start: number
  caret: number
  query: string
}

interface PopupPosition {
  top: number
  left: number
  width: number
  placement: 'top' | 'bottom'
}

interface UseNoteLinkAutocompleteOptions {
  value: string
  onValueChange: (value: string) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
  /** 排除自身,避免生成自引用 */
  excludeNoteId?: number
  maxResults?: number
}

const POPUP_ESTIMATED_HEIGHT = 292
const POPUP_GAP = 6

/**
 * 原生 textarea 的 [[ 双链补全:
 * - 光标像素坐标用 Mirror Div 计算,浮层跟随光标,底部空间不足时自动向上翻转;
 * - 中文输入法拼写期间不拦截按键,compositionend 后再同步触发状态;
 * - 焦点保留在 textarea:上下键选择、Enter 插入、Esc 关闭;鼠标点击使用 onMouseDown 防止失焦。
 */
export function useNoteLinkAutocomplete({
  value,
  onValueChange,
  textareaRef,
  excludeNoteId,
  maxResults = 8,
}: UseNoteLinkAutocompleteOptions) {
  const [trigger, setTrigger] = useState<TriggerState | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [position, setPosition] = useState<PopupPosition | null>(null)
  const composingRef = useRef(false)

  const triggerOpen = trigger !== null
  const queryText = trigger?.query ?? ''

  // 输入停顿后再搜索,避免每个字符发一次请求
  useEffect(() => {
    if (!triggerOpen) return
    const trimmed = queryText.trim()
    const timer = window.setTimeout(
      () => setKeyword(trimmed),
      trimmed.length === 0 ? 0 : 160
    )
    return () => window.clearTimeout(timer)
  }, [triggerOpen, queryText])

  const optionsQuery = useQuery({
    queryKey: ['flashNoteOptions', 'wiki', maxResults, keyword],
    queryFn: () =>
      listFlashNoteOptions({
        keyword: keyword || undefined,
        limit: maxResults,
      }),
    enabled: triggerOpen,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  })

  const suggestions = useMemo(
    () =>
      (optionsQuery.data ?? []).filter((note) => note.id !== excludeNoteId),
    [optionsQuery.data, excludeNoteId]
  )
  const currentIndex =
    suggestions.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), suggestions.length - 1)

  // 浮层坐标:随 textarea 内容、滚动与窗口尺寸更新
  useLayoutEffect(() => {
    if (!trigger) {
      return
    }
    const update = () => {
      const el = textareaRef.current
      if (!el) return
      const caret = getTextareaCaretCoordinates(el, trigger.caret)
      const rect = el.getBoundingClientRect()
      const width = Math.min(320, Math.max(240, window.innerWidth - 16))
      const rawLeft = rect.left + caret.left
      const left = Math.min(
        Math.max(8, rawLeft),
        Math.max(8, window.innerWidth - width - 8)
      )
      const belowTop = rect.top + caret.top + caret.height + POPUP_GAP
      const placeAbove =
        belowTop + POPUP_ESTIMATED_HEIGHT > window.innerHeight - 8
      const top = placeAbove
        ? Math.max(8, rect.top + caret.top - POPUP_GAP - POPUP_ESTIMATED_HEIGHT)
        : belowTop
      setPosition({
        top,
        left,
        width,
        placement: placeAbove ? 'top' : 'bottom',
      })
    }
    update()
    window.addEventListener('resize', update)
    // capture 阶段监听所有滚动容器(弹窗内容、textarea 自身)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [trigger, value, textareaRef])

  const syncTriggerFromElement = (element: HTMLTextAreaElement) => {
    const next = detectNoteLinkTrigger(
      element.value,
      element.selectionStart ?? element.value.length
    )
    if (!next) {
      setTrigger(null)
      return
    }
    if (!trigger || trigger.start !== next.start || trigger.query !== next.query) {
      setActiveIndex(0)
    }
    if (!trigger) {
      setKeyword(next.query.trim())
    }
    setTrigger({ start: next.start, caret: next.end, query: next.query })
  }

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = event.currentTarget.value
    onValueChange(nextValue)
    if (composingRef.current || isNativeComposing(event.nativeEvent)) {
      return
    }
    syncTriggerFromElement(event.currentTarget)
  }

  const handleCompositionStart = () => {
    composingRef.current = true
  }

  const handleCompositionEnd = (
    event: CompositionEvent<HTMLTextAreaElement>
  ) => {
    composingRef.current = false
    syncTriggerFromElement(event.currentTarget)
  }

  const handleBlur = () => {
    setTrigger(null)
  }

  const insertSelection = (note: NoteOption) => {
    const element = textareaRef.current
    if (!element || !trigger) return
    const start = trigger.start
    const end = Math.max(element.selectionEnd ?? trigger.caret, start)
    if (start < 0 || start > end) return
    const syntax = formatNoteLink(note.id, note.title)
    const nextValue =
      element.value.slice(0, start) + syntax + element.value.slice(end)
    onValueChange(nextValue)
    setTrigger(null)
    requestAnimationFrame(() => {
      element.focus()
      const caret = start + syntax.length
      element.setSelectionRange(caret, caret)
    })
  }

  /** 返回 true 表示事件已由补全浮层消费 */
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 中文输入法拼写期间(含 Safari 的 keyCode 229)不拦截任何按键
    if (
      composingRef.current ||
      isNativeComposing(event.nativeEvent) ||
      event.keyCode === 229
    ) {
      return false
    }
    if (!trigger) return false

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (suggestions.length > 0) {
        setActiveIndex((currentIndex + 1) % suggestions.length)
      }
      return true
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (suggestions.length > 0) {
        setActiveIndex(
          (currentIndex - 1 + suggestions.length) % suggestions.length
        )
      }
      return true
    }
    if (event.key === 'Enter') {
      // 保留 Ctrl/Cmd+Enter 给外层提交快捷键
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return false
      }
      event.preventDefault()
      const selected = currentIndex >= 0 ? suggestions[currentIndex] : null
      if (selected) insertSelection(selected)
      return true
    }
    if (event.key === 'Tab' && currentIndex >= 0) {
      event.preventDefault()
      insertSelection(suggestions[currentIndex])
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setTrigger(null)
      return true
    }
    return false
  }

  let popup: ReactNode = null
  if (trigger && position) {
    popup = createPortal(
      <div
        role='listbox'
        aria-label='引用笔记'
        data-note-link-popup='true'
        style={{
          position: 'fixed',
          top: position.top,
          left: position.left,
          width: position.width,
          zIndex: 80,
        }}
        className='overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md'
      >
        <div className='flex items-center gap-1.5 border-b border-border px-3 py-2 text-[11px] text-muted-foreground'>
          <Link2 className='size-3.5 shrink-0' strokeWidth={1.75} />
          <span className='shrink-0'>引用笔记</span>
          {queryText.trim() && (
            <span className='min-w-0 flex-1 truncate text-right'>
              “{queryText.trim()}”
            </span>
          )}
          {optionsQuery.isFetching && (
            <Loader2 className='size-3 shrink-0 animate-spin' />
          )}
        </div>
        <div className='max-h-56 overflow-y-auto p-1'>
          {optionsQuery.isPending ? (
            <div className='flex items-center justify-center gap-2 py-5 text-xs text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              搜索中…
            </div>
          ) : optionsQuery.isError ? (
            <div className='py-5 text-center text-xs text-muted-foreground'>
              笔记加载失败，请稍后重试
            </div>
          ) : suggestions.length === 0 ? (
            <div className='py-5 text-center text-xs text-muted-foreground'>
              {keyword ? '没有匹配的笔记' : '还没有可用笔记'}
            </div>
          ) : (
            suggestions.map((note, index) => (
              <button
                key={note.id}
                type='button'
                role='option'
                aria-selected={index === currentIndex}
                onMouseDown={(event) => {
                  event.preventDefault()
                  insertSelection(note)
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none transition-colors',
                  index === currentIndex
                    ? 'bg-accent text-accent-foreground'
                    : 'text-foreground hover:bg-accent/60'
                )}
              >
                <FileText
                  className='size-3.5 shrink-0 text-muted-foreground'
                  strokeWidth={1.75}
                />
                <span className='min-w-0 flex-1 truncate'>
                  {note.title?.trim() || '未命名笔记'}
                </span>
              </button>
            ))
          )}
        </div>
        <div className='flex items-center justify-between border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground'>
          <span>↑↓ 选择</span>
          <span>Enter 插入 · Esc 关闭</span>
        </div>
      </div>,
      document.body
    )
  }

  return {
    popup,
    handleChange,
    handleKeyDown,
    handleCompositionStart,
    handleCompositionEnd,
    handleBlur,
    close: () => setTrigger(null),
    syncFromTextarea: () => {
      const element = textareaRef.current
      if (element) syncTriggerFromElement(element)
    },
  }
}

function isNativeComposing(nativeEvent: Event): boolean {
  return Boolean((nativeEvent as Event & { isComposing?: boolean }).isComposing)
}
