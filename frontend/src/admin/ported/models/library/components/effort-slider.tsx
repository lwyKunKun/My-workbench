import { useRef } from 'react'
import { cn } from '@/admin/pw-lib/utils'
import { REASONING_EFFORT_OPTIONS } from '@/admin/pw-api/ai-models'

interface EffortSliderProps {
  value: string
  onChange: (value: string) => void
}

/**
 * 思考力度离散滑块（仿 Claude Code effort 选择器）：
 * 左侧当前档位中文名 + 带刻度圆点的滑轨 + 圆钮 + 右侧英文标识徽章。
 * 支持点击轨道跳转、按住拖动、点击下方档位文字及键盘左右键切换。
 */
export function EffortSlider({ value, onChange }: EffortSliderProps) {
  const options = REASONING_EFFORT_OPTIONS
  const lastIndex = options.length - 1
  const foundIndex = options.findIndex((o) => o.value === value)
  const index = foundIndex >= 0 ? foundIndex : 0
  const current = options[index]
  const percentOf = (i: number) => (i / lastIndex) * 100

  const innerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const updateFromClientX = (clientX: number) => {
    const el = innerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = (clientX - rect.left) / rect.width
    const next = Math.min(lastIndex, Math.max(0, Math.round(ratio * lastIndex)))
    if (options[next].value !== current.value) {
      onChange(options[next].value)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(lastIndex, index + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, index - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = lastIndex
    if (next !== null) {
      e.preventDefault()
      onChange(options[next].value)
    }
  }

  return (
    <div className='rounded-xl border border-border bg-muted/20 px-4 py-3.5'>
      <div className='flex items-center gap-3'>
        <span className='w-10 shrink-0 text-sm font-semibold text-foreground'>
          {current.label}
        </span>

        <div
          role='slider'
          tabIndex={0}
          aria-label='默认思考力度'
          aria-valuemin={0}
          aria-valuemax={lastIndex}
          aria-valuenow={index}
          aria-valuetext={`${current.label}（${current.english}）`}
          className='relative flex-1 cursor-pointer touch-none rounded-lg pt-1 pb-7 select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/20'
          onKeyDown={handleKeyDown}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            draggingRef.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            e.currentTarget.focus({ preventScroll: true })
            updateFromClientX(e.clientX)
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) updateFromClientX(e.clientX)
          }}
          onPointerUp={() => {
            draggingRef.current = false
          }}
          onPointerCancel={() => {
            draggingRef.current = false
          }}
        >
          {/* 轨道与圆钮的共同参考容器（左右各让出圆钮半径，保证首尾不溢出） */}
          <div ref={innerRef} className='relative mx-2.5 h-6'>
            <div className='absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-border' />
            <div
              className='absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-primary transition-all duration-150'
              style={{ width: `${percentOf(index)}%` }}
            />
            {options.map((opt, i) => (
              <span
                key={opt.value}
                className={cn(
                  'pointer-events-none absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full',
                  i <= index ? 'bg-primary-foreground' : 'bg-muted-foreground/40'
                )}
                style={{ left: `${percentOf(i)}%` }}
              />
            ))}
            <div
              className='pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-background shadow-sm ring-4 ring-primary/0 transition-[left,box-shadow] duration-150'
              style={{ left: `${percentOf(index)}%` }}
            />
          </div>

          {/* 与刻度严格对齐的档位文字按钮 */}
          <div className='pointer-events-none absolute inset-x-2.5 bottom-0 h-5'>
            {options.map((opt, i) => (
              <button
                key={opt.value}
                type='button'
                className={cn(
                  'pointer-events-auto absolute top-0 cursor-pointer text-xs whitespace-nowrap transition-colors',
                  i === index
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                style={{
                  left: `${percentOf(i)}%`,
                  transform:
                    i === 0
                      ? 'none'
                      : i === lastIndex
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  onChange(opt.value)
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <span className='shrink-0 rounded-full bg-foreground px-2.5 py-1 text-[11px] leading-none font-medium text-background'>
          {current.value === 'default' ? 'auto' : current.english}
        </span>
      </div>

      <p className='mt-2 text-xs text-muted-foreground'>{current.description}</p>
    </div>
  )
}
