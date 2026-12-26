import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { exportImageBlob } from '@mind-elixir/export-mindmap'
import {
  AlignCenter,
  Columns2,
  Download,
  FileImage,
  FileText,
  Loader2,
  Minus,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react'
import MindElixir, {
  generateUUID,
  type MindElixirData,
  type NodeObj,
} from 'mind-elixir'
import 'mind-elixir/style.css'
import { toast } from 'sonner'
import { cn } from '@/admin/pw-lib/utils'
import { useTheme } from '@/admin/context/theme-provider'
import { Button } from '@/admin/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import {
  buildMindMapMarkdown,
  sanitizeMindMapData,
  type MindMapOutlineMeta,
} from './markdown'
import './style.css'
import {
  DEFAULT_THEME_CSS_VARIABLES,
  getMindMapTheme,
  isMindMapThemeId,
  MIND_MAP_THEMES,
  persistPreferredMindMapTheme,
  readPreferredMindMapTheme,
  type MindMapThemeId,
  type MindMapThemePreset,
} from './themes'

type MindElixirInstance = InstanceType<typeof MindElixir>
type ContextMenuOption = {
  focus?: boolean
  link?: boolean
  extend?: Array<{
    name: string
    key?: string
    onclick: (event: MouseEvent) => void
  }>
}

const EMOJI_OPTIONS = ['🚀', '✅', '🔥', '💡'] as const
const TAG_OPTIONS = ['P0', '核心', '待办'] as const

export interface MindMapViewerHandle {
  getDataString: () => string
  getMarkdownOutline: (meta?: MindMapOutlineMeta) => string
  setTheme: (themeId: MindMapThemeId) => void
  toCenter: () => void
  scaleFit: () => void
  setDirection: (direction: 0 | 1 | 2 | 3) => void
  undo: () => void
  redo: () => void
  addChild: () => void
  addSibling: () => void
  createSummary: () => void
  exportPng: (options: { fileName: string }) => Promise<void>
  exportMarkdown: (options: { fileName: string } & MindMapOutlineMeta) => void
  zoomIn: () => void
  zoomOut: () => void
  decorateSelected: (decoration: string, kind: 'icon' | 'tag') => void
  toggleSelectedHighlight: () => void
  getSelectedNode: () => NodeObj | null
  flushChanges: () => void
  replaceData: (data: string | MindElixirData) => void
}

export interface MindMapViewerProps {
  data: string | MindElixirData
  editable?: boolean
  className?: string
  onReady?: (mind: MindElixirInstance) => void
  onChange?: (data: MindElixirData) => void
  onSelectedNodeChange?: (node: NodeObj | null) => void
  onAIGenerateChildren?: (nodeTopic: string) => Promise<string[]>
  fileName?: string
  outlineMeta?: MindMapOutlineMeta
  defaultThemeId?: MindMapThemeId
}

/**
 * 通用思维导图查看/编辑器(mind-elixir 原生库封装)。
 * <p>editable=false 时保留画布拖拽、滚轮缩放与分支展开/收起,仅禁止节点编辑。</p>
 */
export const MindMapViewer = forwardRef<
  MindMapViewerHandle,
  MindMapViewerProps
>(function MindMapViewer(
  {
    data,
    editable = false,
    className,
    onReady,
    onChange,
    onSelectedNodeChange,
    onAIGenerateChildren,
    fileName = '思维导图',
    outlineMeta,
    defaultThemeId,
  },
  ref
) {
  const { resolvedTheme } = useTheme()
  const [themeState, setThemeState] = useState(() => {
    const stored = readPreferredMindMapTheme()
    const defaultId = defaultThemeId ?? stored ?? systemThemeId(resolvedTheme)
    return {
      id: defaultId,
      source:
        defaultThemeId !== undefined ? 'prop' : stored ? 'storage' : 'system',
    }
  })
  const activeThemeId =
    themeState.source === 'prop'
      ? (defaultThemeId ?? themeState.id)
      : themeState.source === 'storage'
        ? themeState.id
        : systemThemeId(resolvedTheme)
  const activeTheme = getMindMapTheme(activeThemeId)
  const containerRef = useRef<HTMLDivElement>(null)
  const mindRef = useRef<MindElixirInstance | null>(null)
  const readyRef = useRef(false)
  const selectedThemeRef = useRef(activeTheme)
  const onReadyRef = useRef(onReady)
  const onChangeRef = useRef(onChange)
  const onSelectedNodeChangeRef = useRef(onSelectedNodeChange)
  const aiGenerateRef = useRef(onAIGenerateChildren)
  const outlineMetaRef = useRef(outlineMeta)
  const debounceTimerRef = useRef<number | null>(null)
  const readyTimerRef = useRef<number | null>(null)
  const resetTimerRef = useRef<number | null>(null)
  const [selectedNode, setSelectedNode] = useState<NodeObj | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const shell = containerRef.current?.parentElement
    if (!shell) return
    const previousVariables = new Map<string, string>()
    const updatedVariables = new Set<string>()
    for (const [variable, value] of Object.entries(
      DEFAULT_THEME_CSS_VARIABLES
    )) {
      previousVariables.set(variable, shell.style.getPropertyValue(variable))
      shell.style.setProperty(variable, value)
      updatedVariables.add(variable)
    }
    selectedThemeRef.current = activeTheme
    for (const [variable, value] of Object.entries(
      activeTheme.theme.cssVar ?? {}
    )) {
      if (variable.startsWith('--pw-') && !previousVariables.has(variable)) {
        previousVariables.set(variable, shell.style.getPropertyValue(variable))
      }
      if (variable.startsWith('--pw-')) {
        shell.style.setProperty(variable, value)
        updatedVariables.add(variable)
      }
    }
    shell.setAttribute('data-mind-theme', activeTheme.id)
    return () => {
      for (const variable of updatedVariables) {
        const previous = previousVariables.get(variable)
        if (previous) shell.style.setProperty(variable, previous)
        else shell.style.removeProperty(variable)
      }
    }
  }, [activeTheme])

  useEffect(() => {
    onReadyRef.current = onReady
    onChangeRef.current = onChange
    onSelectedNodeChangeRef.current = onSelectedNodeChange
    aiGenerateRef.current = onAIGenerateChildren
    outlineMetaRef.current = outlineMeta
  }, [
    onReady,
    onChange,
    onSelectedNodeChange,
    onAIGenerateChildren,
    outlineMeta,
  ])

  // 初始化/销毁:先清空容器,StrictMode 二次挂载不残留画布
  useEffect(() => {
    const el = containerRef.current
    if (!el) {
      return
    }
    let cancelled = false
    const parsed = parseMindMapData(data)
    if (!parsed) {
      const errorTimer = window.setTimeout(() => {
        if (!cancelled) setError('导图数据无效')
      }, 0)
      return () => {
        cancelled = true
        window.clearTimeout(errorTimer)
      }
    }

    let subscribed = false
    resetTimerRef.current = window.setTimeout(() => {
      if (!cancelled) {
        setError(null)
        setReady(false)
        setSelectedNode(null)
      }
      resetTimerRef.current = null
    }, 0)
    const handleOperation = () => {
      if (!editable || cancelled) return
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null
        if (cancelled) return
        onChangeRef.current?.(sanitizeMindMapData(mind.getData()))
      }, 350)
    }
    const handleSelection = () => {
      const current = mind.currentNode?.nodeObj ?? null
      setSelectedNode(current ? { ...current } : null)
      onSelectedNodeChangeRef.current?.(current)
    }
    readyRef.current = false
    el.innerHTML = ''
    const mind = new MindElixir({
      el,
      direction: (parsed.direction ?? MindElixir.SIDE) as 0 | 1 | 2 | 3,
      editable,
      toolBar: false,
      contextMenu: editable
        ? buildContextMenu(
            () => mindRef.current,
            () => aiGenerateRef.current,
            () => onChangeRef.current,
            () => !cancelled,
            setAiLoading
          )
        : false,
      keypress: editable,
      theme: activeTheme.theme,
    })
    mindRef.current = mind

    const boot = async () => {
      try {
        const initError = await mind.init(cloneData(parsed))
        if (cancelled) {
          return
        }
        if (initError) {
          setError(initError.message || '导图初始化失败')
          return
        }
        // 初始化后重应用当前选择的画布主题,实例本身保持不变。
        mind.changeTheme(selectedThemeRef.current.theme, true)
        el.setAttribute('data-mind-theme', selectedThemeRef.current.id)
        mind.toCenter()
        mind.bus.addListener('operation', handleOperation)
        mind.bus.addListener('selectNodes', handleSelection)
        mind.bus.addListener('unselectNodes', handleSelection)
        mind.bus.addListener('changeDirection', handleOperation)
        subscribed = true
        readyRef.current = true
        readyTimerRef.current = window.setTimeout(() => {
          if (!cancelled) setReady(true)
          readyTimerRef.current = null
        }, 0)
        onReadyRef.current?.(mind)
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '导图初始化失败')
        }
      }
    }
    void boot()

    return () => {
      cancelled = true
      readyRef.current = false
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      if (readyTimerRef.current !== null) {
        window.clearTimeout(readyTimerRef.current)
        readyTimerRef.current = null
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
        resetTimerRef.current = null
      }
      if (subscribed) {
        mind.bus.removeListener('operation', handleOperation)
        mind.bus.removeListener('selectNodes', handleSelection)
        mind.bus.removeListener('unselectNodes', handleSelection)
        mind.bus.removeListener('changeDirection', handleOperation)
      }
      try {
        mind.destroy()
      } catch {
        // 初始化未完成时 destroy 可能抛错,忽略
      }
      el.innerHTML = ''
      mindRef.current = null
    }
    // data 使用稳定字符串(编辑页/弹窗均按 id 重挂载),不随每次渲染重建
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, editable])

  // 主题仅在现有实例上切换,不重建画布或清空 undo/redo 历史。
  useEffect(() => {
    if (!readyRef.current || !mindRef.current) {
      return
    }
    mindRef.current.changeTheme(activeTheme.theme, true)
    containerRef.current?.setAttribute('data-mind-theme', activeTheme.id)
  }, [activeTheme])

  useImperativeHandle(
    ref,
    () => ({
      getDataString: () => {
        const mind = mindRef.current
        if (!mind) {
          return ''
        }
        return JSON.stringify(sanitizeMindMapData(mind.getData()))
      },
      getMarkdownOutline: (meta) => {
        const mind = mindRef.current
        if (!mind) {
          return ''
        }
        return buildMindMapMarkdown(mind.getData(), meta)
      },
      toCenter: () => mindRef.current?.toCenter(),
      scaleFit: () => mindRef.current?.scaleFit(),
      setTheme: (themeId) => {
        const preset = getMindMapTheme(themeId)
        persistPreferredMindMapTheme(themeId)
        setThemeState({ id: themeId, source: 'storage' })
        mindRef.current?.changeTheme(preset.theme, true)
        containerRef.current?.setAttribute('data-mind-theme', preset.id)
      },
      setDirection: (direction) => {
        const mind = mindRef.current
        if (!mind) {
          return
        }
        if (direction === 1) {
          mind.initRight()
        } else if (direction === 2) {
          mind.initSide()
        } else if (direction === 3) {
          mind.initDown()
        } else {
          mind.initLeft()
        }
        onChangeRef.current?.(sanitizeMindMapData(mind.getData()))
      },
      zoomIn: () => {
        const mind = mindRef.current
        if (mind) {
          mind.scale(Math.min(mind.scaleMax, mind.scaleVal + 0.1))
        }
      },
      zoomOut: () => {
        const mind = mindRef.current
        if (mind) {
          mind.scale(Math.max(mind.scaleMin, mind.scaleVal - 0.1))
        }
      },
      decorateSelected: (decoration, kind) => {
        const mind = mindRef.current
        const current = mind?.currentNode
        if (!mind || !current) {
          toast.error('请先选择一个节点')
          return
        }
        const node = current.nodeObj
        if (kind === 'icon') {
          const icons = node.icons ?? []
          const next = icons.includes(decoration)
            ? icons.filter((icon) => icon !== decoration)
            : [...icons, decoration]
          void mind.reshapeNode(current, { icons: next }).then(() => {
            onChangeRef.current?.(sanitizeMindMapData(mind.getData()))
          })
        } else {
          const tags = node.tags ?? []
          const hasTag = tags.some((tag) =>
            typeof tag === 'string'
              ? tag === decoration
              : tag.text === decoration
          )
          const next = hasTag
            ? tags.filter((tag) =>
                typeof tag === 'string'
                  ? tag !== decoration
                  : tag.text !== decoration
              )
            : [...tags, decoration]
          void mind.reshapeNode(current, { tags: next }).then(() => {
            onChangeRef.current?.(sanitizeMindMapData(mind.getData()))
          })
        }
      },
      toggleSelectedHighlight: () =>
        toggleNodeHighlight(mindRef.current, (data) =>
          onChangeRef.current?.(data)
        ),
      getSelectedNode: () => {
        const node = mindRef.current?.currentNode?.nodeObj
        return node ? { ...node } : null
      },
      flushChanges: () => {
        const mind = mindRef.current
        if (!mind) return
        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current)
          debounceTimerRef.current = null
        }
        onChangeRef.current?.(sanitizeMindMapData(mind.getData()))
      },
      replaceData: (nextData) => {
        const mind = mindRef.current
        const parsed = parseMindMapData(nextData)
        if (!mind || !parsed) return
        mind.refresh(cloneData(parsed))
        mind.clearHistory?.()
        mind.toCenter()
      },
      undo: () => mindRef.current?.undo(),
      redo: () => mindRef.current?.redo(),
      addChild: () => {
        void mindRef.current?.addChild()
      },
      addSibling: () => {
        void mindRef.current?.insertSibling('after')
      },
      createSummary: () => mindRef.current?.createSummary(),
      exportPng: async ({ fileName }) => {
        const mind = mindRef.current
        if (!mind) {
          return
        }
        mind.scaleFit()
        await nextFrame()
        const blob = await exportImageBlob(mind, 'png', {
          watermarkEnabled: false,
          scale: 3,
          backgroundColor: selectedThemeRef.current.canvasColor,
        })
        downloadBlob(blob, `${safeFileName(fileName)}.png`)
      },
      exportMarkdown: ({ fileName, summary, tags }) => {
        const mind = mindRef.current
        if (!mind) {
          return
        }
        const text = buildMindMapMarkdown(mind.getData(), {
          ...outlineMetaRef.current,
          summary: summary ?? outlineMetaRef.current?.summary,
          tags: tags ?? outlineMetaRef.current?.tags,
        })
        downloadBlob(
          new Blob([text], { type: 'text/markdown;charset=utf-8' }),
          `${safeFileName(fileName)}.md`
        )
      },
    }),
    []
  )

  return (
    <div
      className={cn(
        'pw-mind-map-shell',
        'relative h-full min-h-140 w-full overflow-hidden',
        className
      )}
      data-theme={resolvedTheme}
      data-mind-theme={activeTheme.id}
    >
      <div
        ref={containerRef}
        data-theme={resolvedTheme}
        data-mind-theme={activeTheme.id}
        className='pw-mind-map h-full w-full'
      />
      {editable && !error && (
        <div className='pw-mind-map-toolbar absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border border-stone-200/80 bg-[#fffefa]/90 p-1.5 shadow-[0_12px_36px_rgba(67,58,43,0.14)] backdrop-blur-xl dark:border-stone-700/80 dark:bg-[#292a27]/92'>
          <div className='flex shrink-0 items-center gap-0.5'>
            <ToolButton
              label='左侧分布'
              onClick={() => mindRef.current?.initLeft()}
            >
              <PanelLeft />
            </ToolButton>
            <ToolButton
              label='右侧分布'
              onClick={() => mindRef.current?.initRight()}
            >
              <PanelRight />
            </ToolButton>
            <ToolButton
              label='两侧分布'
              onClick={() => mindRef.current?.initSide()}
            >
              <Columns2 />
            </ToolButton>
          </div>
          <ToolbarDivider />
          <div className='flex shrink-0 items-center gap-0.5'>
            <ToolButton
              label='缩小'
              onClick={() => {
                const mind = mindRef.current
                if (mind)
                  mind.scale(Math.max(mind.scaleMin, mind.scaleVal - 0.1))
              }}
            >
              <Minus />
            </ToolButton>
            <ToolButton
              label='放大'
              onClick={() => {
                const mind = mindRef.current
                if (mind)
                  mind.scale(Math.min(mind.scaleMax, mind.scaleVal + 0.1))
              }}
            >
              <Plus />
            </ToolButton>
            <ToolButton
              label='居中复位'
              onClick={() => mindRef.current?.toCenter()}
            >
              <AlignCenter />
            </ToolButton>
          </div>
          <ToolbarDivider />
          <div className='flex shrink-0 items-center gap-0.5'>
            <ToolButton
              label='撤销'
              onClick={() => mindRef.current?.undo()}
              disabled={!ready}
            >
              <Undo2 />
            </ToolButton>
            <ToolButton
              label='重做'
              onClick={() => mindRef.current?.redo()}
              disabled={!ready}
            >
              <Redo2 />
            </ToolButton>
          </div>
          <ToolbarDivider />
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='size-8 shrink-0 rounded-xl text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700'
                    aria-label='切换画布主题'
                    disabled={!ready}
                  >
                    <Palette className='size-4' />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>切换画布主题</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align='center' side='top' className='w-52'>
              <DropdownMenuLabel>画布主题</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={activeThemeId}
                onValueChange={(value) => {
                  if (!isMindMapThemeId(value)) return
                  const mind = mindRef.current
                  const preset = getMindMapTheme(value)
                  persistPreferredMindMapTheme(value)
                  setThemeState({ id: value, source: 'storage' })
                  mind?.changeTheme(preset.theme, true)
                  containerRef.current?.setAttribute('data-mind-theme', value)
                }}
              >
                {MIND_MAP_THEMES.map((theme) => (
                  <DropdownMenuRadioItem key={theme.id} value={theme.id}>
                    <span
                      className='size-3 rounded-full border border-black/10 shadow-sm dark:border-white/15'
                      style={{ backgroundColor: theme.previewColor }}
                      aria-hidden='true'
                    />
                    <span>{theme.name}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-8 shrink-0 rounded-xl text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700'
                aria-label='节点装饰'
                disabled={!ready || !selectedNode}
              >
                <Sparkles className='size-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='center' side='top' className='w-44'>
              <DropdownMenuLabel>节点标记</DropdownMenuLabel>
              {EMOJI_OPTIONS.map((emoji) => (
                <DropdownMenuItem
                  key={emoji}
                  onClick={() =>
                    decorateNode(mindRef.current, emoji, 'icon', (data) =>
                      onChangeRef.current?.(data)
                    )
                  }
                >
                  {emoji} 表情
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {TAG_OPTIONS.map((tag) => (
                <DropdownMenuItem
                  key={tag}
                  onClick={() =>
                    decorateNode(mindRef.current, tag, 'tag', (data) =>
                      onChangeRef.current?.(data)
                    )
                  }
                >
                  {tag} 标签
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-8 shrink-0 rounded-xl text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700'
                aria-label='导出'
                disabled={!ready}
              >
                <Download className='size-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' side='top' className='w-48'>
              <DropdownMenuItem
                onClick={() =>
                  void downloadPng(
                    mindRef.current,
                    fileName,
                    selectedThemeRef.current
                  )
                }
              >
                <FileImage className='size-4' />
                高清 PNG
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  downloadMarkdown(
                    mindRef.current,
                    fileName,
                    outlineMetaRef.current
                  )
                }
              >
                <FileText className='size-4' />
                Markdown 大纲
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {aiLoading && (
            <span className='flex shrink-0 items-center gap-1 px-2 text-[11px] text-stone-500'>
              <Loader2 className='size-3 animate-spin' />
              AI 扩写中
            </span>
          )}
        </div>
      )}
      {error && (
        <div className='absolute inset-0 flex items-center justify-center bg-background/85 px-6 text-center text-sm text-muted-foreground'>
          {error}
        </div>
      )}
    </div>
  )
})

function parseMindMapData(
  data: string | MindElixirData
): MindElixirData | null {
  try {
    const parsed = typeof data === 'string' ? JSON.parse(data) : data
    if (
      parsed &&
      typeof parsed === 'object' &&
      'nodeData' in parsed &&
      parsed.nodeData
    ) {
      return parsed as MindElixirData
    }
    return null
  } catch {
    return null
  }
}

function cloneData(data: MindElixirData): MindElixirData {
  return JSON.parse(JSON.stringify(data)) as MindElixirData
}

function systemThemeId(resolvedTheme: 'light' | 'dark'): MindMapThemeId {
  return resolvedTheme === 'dark' ? 'charcoal-night' : 'warm-paper'
}

function buildContextMenu(
  getMind: () => MindElixirInstance | null,
  getGenerator: () => MindMapViewerProps['onAIGenerateChildren'],
  getOnChange: () => MindMapViewerProps['onChange'],
  isActive: () => boolean,
  setLoading: (loading: boolean) => void
): ContextMenuOption {
  return {
    focus: true,
    extend: [
      {
        name: '标记/取消重点节点',
        onclick: () =>
          toggleNodeHighlight(getMind(), (data) => getOnChange()?.(data)),
      },
      {
        name: '添加总结/大括号',
        onclick: () => getMind()?.createSummary(),
      },
      {
        name: 'AI 脑暴扩写子节点',
        onclick: () =>
          void generateChildren(
            getMind(),
            getGenerator(),
            isActive,
            setLoading
          ),
      },
    ],
  }
}

function decorateNode(
  mind: MindElixirInstance | null,
  decoration: string,
  kind: 'icon' | 'tag',
  onChange: (data: MindElixirData) => void
) {
  const current = mind?.currentNode
  if (!mind || !current) {
    toast.error('请先选择一个节点')
    return
  }
  const node = current.nodeObj
  if (kind === 'icon') {
    const icons = node.icons ?? []
    const next = icons.includes(decoration)
      ? icons.filter((icon) => icon !== decoration)
      : [...icons, decoration]
    void mind.reshapeNode(current, { icons: next }).then(() => {
      onChange(sanitizeMindMapData(mind.getData()))
    })
    return
  }
  const tags = node.tags ?? []
  const hasTag = tags.some((tag) =>
    typeof tag === 'string' ? tag === decoration : tag.text === decoration
  )
  const next = hasTag
    ? tags.filter((tag) =>
        typeof tag === 'string' ? tag !== decoration : tag.text !== decoration
      )
    : [...tags, decoration]
  void mind.reshapeNode(current, { tags: next }).then(() => {
    onChange(sanitizeMindMapData(mind.getData()))
  })
}

function toggleNodeHighlight(
  mind: MindElixirInstance | null,
  onChange: (data: MindElixirData) => void
) {
  const current = mind?.currentNode
  if (!mind || !current) {
    toast.error('请先选择一个节点')
    return
  }
  const node = current.nodeObj
  const metadata = (node.metadata ?? {}) as Record<string, unknown>
  const marker = metadata.__pwHighlight as
    | { active?: boolean; style?: NodeObj['style'] }
    | undefined
  const nextMetadata = { ...metadata }
  if (marker?.active) {
    delete nextMetadata.__pwHighlight
    void mind
      .reshapeNode(current, {
        style: marker.style ?? {},
        metadata: nextMetadata,
      })
      .then(() => {
        onChange(sanitizeMindMapData(mind.getData()))
      })
    return
  }
  nextMetadata.__pwHighlight = { active: true, style: node.style ?? {} }
  void mind
    .reshapeNode(current, {
      style: {
        ...node.style,
        background: '#F3E8C8',
        fontWeight: '700',
        color: '#51452D',
      },
      metadata: nextMetadata,
    })
    .then(() => {
      onChange(sanitizeMindMapData(mind.getData()))
    })
}

async function generateChildren(
  mind: MindElixirInstance | null,
  generator: MindMapViewerProps['onAIGenerateChildren'],
  isActive: () => boolean,
  setLoading: (loading: boolean) => void
) {
  const current = mind?.currentNode
  if (!mind || !current) {
    toast.error('请先选择一个节点')
    return
  }
  if (!generator) {
    toast.error('尚未配置 AI 脑暴服务')
    return
  }
  setLoading(true)
  try {
    const topics = await generator(current.nodeObj.topic)
    for (const topic of topics.map((item) => item.trim()).filter(Boolean)) {
      if (!isActive()) return
      const child: NodeObj = {
        id: generateUUID(),
        topic,
        children: [],
      }
      await mind.addChild(current, child)
    }
    if (isActive() && topics.length > 0) {
      toast.success(`已扩写 ${topics.length} 个子节点`)
    }
  } catch (error) {
    if (isActive()) {
      toast.error(error instanceof Error ? error.message : 'AI 脑暴扩写失败')
    }
  } finally {
    if (isActive()) setLoading(false)
  }
}

async function downloadPng(
  mind: MindElixirInstance | null,
  name: string,
  theme: MindMapThemePreset
) {
  if (!mind) return
  mind.scaleFit()
  await nextFrame()
  const blob = await exportImageBlob(mind, 'png', {
    watermarkEnabled: false,
    scale: 3,
    backgroundColor: theme.canvasColor,
  })
  downloadBlob(blob, `${safeFileName(name)}.png`)
}

function downloadMarkdown(
  mind: MindElixirInstance | null,
  name: string,
  meta?: MindMapOutlineMeta
) {
  if (!mind) return
  const text = buildMindMapMarkdown(mind.getData(), meta)
  downloadBlob(
    new Blob([text], { type: 'text/markdown;charset=utf-8' }),
    `${safeFileName(name)}.md`
  )
}

function ToolButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-8 shrink-0 rounded-xl text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700'
          onClick={onClick}
          aria-label={label}
          disabled={disabled}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function ToolbarDivider() {
  return (
    <span className='mx-0.5 h-5 w-px shrink-0 bg-stone-200 dark:bg-stone-700' />
  )
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

function safeFileName(name: string): string {
  const sanitized = name
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim()
    .slice(0, 60)
  return sanitized || '思维导图'
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
