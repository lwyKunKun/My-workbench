import { type RefObject, useCallback, useEffect, useState } from 'react'
import { ArrowUp, CircleHelp, Globe, Square } from 'lucide-react'
import type { AiRuntimeOptions } from '@/admin/pw-api/ai-models'
import type { KbSpace } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { ModelPicker } from './model-picker'
import { PromptQuickPicker } from './prompt-quick-picker'
import { SpacePicker } from './space-picker'

interface ChatComposerProps {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  onStop: () => void
  streaming: boolean
  spaces: KbSpace[]
  spacesLoading?: boolean
  spaceId?: number
  onSpaceChange: (spaceId: number) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
  modelOptions?: AiRuntimeOptions
  selectedModelId?: number
  onModelChange: (modelId: number | undefined) => void
  webSearchEnabled: boolean
  webSearchDisabledReason?: string
  onWebSearchChange: (enabled: boolean) => void
}

const LINE_HEIGHT = 24
const MAX_ROWS = 8
const MAX_HEIGHT = LINE_HEIGHT * MAX_ROWS + 20

/**
 * 底部一体式输入控制台:空间选择、快捷提示词、自动增高、发送/停止。
 */
export function ChatComposer({
  value,
  onValueChange,
  onSubmit,
  onStop,
  streaming,
  spaces,
  spacesLoading,
  spaceId,
  onSpaceChange,
  textareaRef,
  modelOptions,
  selectedModelId,
  onModelChange,
  webSearchEnabled,
  webSearchDisabledReason,
  onWebSearchChange,
}: ChatComposerProps) {
  const [spaceOpen, setSpaceOpen] = useState(false)
  const [promptOpen, setPromptOpen] = useState(false)

  const resize = useCallback(() => {
    const element = textareaRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`
  }, [textareaRef])

  useEffect(() => {
    resize()
  }, [value, resize])

  const canSend = Boolean(spaceId) && value.trim().length > 0 && !streaming
  const webSearchDisabled = streaming || Boolean(webSearchDisabledReason)
  const webSearchTooltip =
    webSearchDisabledReason ??
    (streaming
      ? '生成中暂不可切换联网搜索'
      : webSearchEnabled
        ? '已开启：模型会按需调用 web_search，并在回答中注明来源链接'
        : '开启后模型可按需联网搜索时效性信息')

  const handleChange = (next: string, isComposing: boolean) => {
    if (isComposing) {
      onValueChange(next)
      return
    }
    // 行首输入 / 唤起提示词浮层;行首输入 @ 唤起空间选择
    if (
      next.endsWith('/') &&
      (next.length === 1 || /\s/.test(next[next.length - 2] ?? ''))
    ) {
      onValueChange(next.slice(0, -1))
      setSpaceOpen(false)
      setPromptOpen(true)
      return
    }
    if (
      next.endsWith('@') &&
      (next.length === 1 || /\s/.test(next[next.length - 2] ?? ''))
    ) {
      onValueChange(next.slice(0, -1))
      setPromptOpen(false)
      setSpaceOpen(true)
      return
    }
    onValueChange(next)
  }

  return (
    <div className='rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow] focus-within:border-[#18181B] focus-within:ring-2 focus-within:ring-zinc-900/10 dark:shadow-none dark:focus-within:border-[#E4E4E7] dark:focus-within:ring-white/10'>
      <textarea
        ref={textareaRef}
        rows={2}
        value={value}
        aria-label='向知识库提问'
        placeholder='问点什么…  Enter 发送，Shift + Enter 换行'
        onChange={(event) =>
          handleChange(
            event.target.value,
            (event.nativeEvent as InputEvent).isComposing
          )
        }
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            if (promptOpen || spaceOpen) return
            event.preventDefault()
            if (canSend) onSubmit()
          }
        }}
        className='block [field-sizing:fixed] max-h-[212px] min-h-[64px] w-full resize-none overflow-y-auto rounded-t-xl bg-transparent px-4 pt-3 pb-1 text-[15px] leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-50'
        style={{ height: LINE_HEIGHT * 2 + 20 }}
      />

      <div className='flex items-center gap-1 px-2 pt-1 pb-2'>
        <div className='flex min-w-0 items-center gap-0.5'>
          <SpacePicker
            spaces={spaces}
            spaceId={spaceId}
            loading={spacesLoading}
            open={spaceOpen}
            onOpenChange={(next) => {
              if (next) setPromptOpen(false)
              setSpaceOpen(next)
            }}
            onSelect={onSpaceChange}
          />
          <PromptQuickPicker
            open={promptOpen}
            onOpenChange={(next) => {
              if (next) setSpaceOpen(false)
              setPromptOpen(next)
            }}
          />
          <ModelPicker
            options={modelOptions}
            selectedModelId={selectedModelId}
            onModelChange={onModelChange}
            disabled={streaming}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className='inline-flex'>
                <button
                  type='button'
                  aria-label='联网搜索'
                  aria-pressed={webSearchEnabled}
                  disabled={webSearchDisabled}
                  onClick={() => onWebSearchChange(!webSearchEnabled)}
                  className={cn(
                    'flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45',
                    webSearchEnabled
                      ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                  )}
                >
                  <Globe className='size-3.5' />
                  联网搜索
                </button>
              </span>
            </TooltipTrigger>
            <TooltipContent side='top' className='max-w-64 text-balance'>
              {webSearchTooltip}
            </TooltipContent>
          </Tooltip>
        </div>

        <div className='ms-auto flex items-center gap-1.5'>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type='button'
                aria-label='输入与检索说明'
                className='flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/10 focus-visible:outline-none'
              >
                <CircleHelp className='size-4' />
              </button>
            </TooltipTrigger>
            <TooltipContent side='top' className='max-w-64 text-balance'>
              自动改写追问 · 携带最近 3 轮上下文
            </TooltipContent>
          </Tooltip>

          {streaming ? (
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={onStop}
              className='h-8 gap-1.5 rounded-lg border-border px-3 text-xs'
            >
              <Square className='size-3.5 fill-current' />
              停止生成
            </Button>
          ) : (
            <Button
              type='button'
              size='sm'
              onClick={onSubmit}
              disabled={!canSend}
              className='h-8 gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100'
            >
              <ArrowUp className='size-4' />
              发送
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
