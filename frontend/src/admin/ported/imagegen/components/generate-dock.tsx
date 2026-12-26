import { useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ImagePlus, Loader2, Minus, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { uploadOss } from '@/admin/pw-api/oss'
import type { AiModelOption } from '@/admin/pw-api/ai-models'
import { splitSizes } from '@/admin/ported/imagegen/lib'
import { Button } from '@/admin/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Textarea } from '@/admin/components/ui/textarea'

const REFERENCE_MAX_BYTES = 10 * 1024 * 1024

/** 指令坞引用的参考图（对象键来自本站上传/既有作品） */
export interface DockReference {
  fileName: string
  url: string
}

interface GenerateDockProps {
  selected: AiModelOption | undefined
  models: AiModelOption[]
  modelsLoading: boolean
  emptyHint?: string | null
  submitting: boolean
  modelId: string
  onModelChange: (value: string) => void
  prompt: string
  onPromptChange: (value: string) => void
  size: string
  onSizeChange: (value: string) => void
  count: number
  onCountChange: (value: number) => void
  reference: DockReference | null
  onReferenceChange: (reference: DockReference | null) => void
  onSubmit: () => void
}

/**
 * 底部悬浮指令坞：参考图槽 + 提示词多行输入(Ctrl/Cmd+Enter 提交）+ 生成按钮;
 * 下层紧凑工具条（模型/尺寸/张数步进 + 字数与快捷键提示）。
 * 状态全部由工作台页面持有，本组件纯受控。
 */
export function GenerateDock({
  selected,
  models,
  modelsLoading,
  emptyHint,
  submitting,
  modelId,
  onModelChange,
  prompt,
  onPromptChange,
  size,
  onSizeChange,
  count,
  onCountChange,
  reference,
  onReferenceChange,
  onSubmit,
}: GenerateDockProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const spec = selected?.spec
  const sizeOptions = splitSizes(spec?.sizes)
  // 指令坞单次最多 4 张（不超过模型上限）
  const maxCount = Math.min(spec?.maxCount ?? 1, 4)

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadOss(file),
    onSuccess: (oss) => {
      onReferenceChange({ fileName: oss.fileName, url: oss.url })
      toast.success('参考图已上传')
    },
  })

  const handlePickFile = (file?: File | null) => {
    if (!file) return
    if (!file.type.startsWith('image/') || file.type.includes('svg')) {
      toast.error('仅支持 png/jpeg/webp 等位图文件')
      return
    }
    if (file.size > REFERENCE_MAX_BYTES) {
      toast.error('参考图不能超过 10MB')
      return
    }
    uploadMutation.mutate(file)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!submitting) onSubmit()
    }
  }

  const canSubmit = !submitting && !!selected && !!prompt.trim()

  return (
    <div className='mx-auto w-full max-w-3xl rounded-2xl border border-border bg-card p-3.5 shadow-sm'>
      {/* 上层输入区 */}
      <div className='flex items-end gap-2.5'>
        {spec?.supportReference === '1' && (
          <div className='relative size-14 shrink-0'>
            {reference ? (
              <div className='relative size-14 overflow-hidden rounded-lg border border-border'>
                {reference.url ? (
                  <img
                    src={reference.url}
                    alt='参考图'
                    className='size-full object-cover'
                  />
                ) : (
                  <div className='flex size-full items-center justify-center text-[9px] text-muted-foreground'>
                    已保留
                  </div>
                )}
                <button
                  type='button'
                  title='移除参考图'
                  aria-label='移除参考图'
                  className='absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-foreground text-background'
                  onClick={() => onReferenceChange(null)}
                >
                  <X className='size-3' />
                </button>
              </div>
            ) : (
              <button
                type='button'
                title='上传参考图'
                aria-label='上传参考图'
                className='flex size-full flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-zinc-400/60 text-muted-foreground transition-colors hover:border-zinc-500 hover:text-foreground dark:border-[#3A3A42] dark:hover:border-zinc-500'
                disabled={uploadMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadMutation.isPending ? (
                  <Loader2 className='size-4 animate-spin' />
                ) : (
                  <ImagePlus className='size-4' />
                )}
                <span className='text-[9px] leading-none'>参考图</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type='file'
              accept='image/png,image/jpeg,image/webp'
              className='hidden'
              onChange={(e) => {
                handlePickFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
        )}

        <Textarea
          rows={2}
          className='min-h-0 flex-1 resize-none field-sizing-fixed'
          placeholder='描述想生成的画面，中英文均可；越具体效果越稳定'
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />

        <Button
          type='button'
          className='h-10 shrink-0 px-6'
          disabled={!canSubmit}
          onClick={onSubmit}
        >
          {submitting && <Loader2 className='animate-spin' />}
          生成
        </Button>
      </div>

      {/* 下层紧凑工具条 */}
      <div className='mt-2.5 flex flex-wrap items-center gap-2'>
        <Select value={modelId} onValueChange={onModelChange}>
          <SelectTrigger className='h-8 w-[210px] text-xs' disabled={modelsLoading}>
            <SelectValue placeholder={modelsLoading ? '加载中…' : '选择模型'} />
          </SelectTrigger>
          <SelectContent>
            {models.map((m) => (
              <SelectItem key={m.id} value={String(m.id)}>
                {m.displayName}（{m.providerName}）
                {m.spec.supportReference === '1' ? ' · 可参考图' : ''}
                {(m.spec.maxCount ?? 1) > 1 ? ` · ≤${m.spec.maxCount}张` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={size} onValueChange={onSizeChange}>
          <SelectTrigger className='h-8 w-[120px] text-xs' disabled={!selected}>
            <SelectValue placeholder='尺寸' />
          </SelectTrigger>
          <SelectContent>
            {sizeOptions.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className='flex items-center gap-1'>
          <Button
            type='button'
            variant='outline'
            size='icon'
            className='size-6 rounded-md'
            disabled={count <= 1}
            onClick={() => onCountChange(Math.max(1, count - 1))}
            aria-label='减少张数'
          >
            <Minus className='size-3' />
          </Button>
          <span className='w-6 text-center text-xs font-medium'>{count}</span>
          <Button
            type='button'
            variant='outline'
            size='icon'
            className='size-6 rounded-md'
            disabled={count >= maxCount}
            onClick={() => onCountChange(Math.min(maxCount, count + 1))}
            aria-label='增加张数'
          >
            <Plus className='size-3' />
          </Button>
          <span className='text-[11px] text-muted-foreground'>张</span>
        </div>

        <span className='ms-auto text-[11px] text-muted-foreground'>
          {prompt.length} 字 · Ctrl/⌘ + Enter 生成
        </span>
      </div>

      {!modelsLoading && models.length === 0 && (
        <p className='mt-2 rounded-md border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-xs leading-5 text-amber-700 dark:text-amber-400'>
          {emptyHint || '暂无可用绘画模型,请先到模型中心检查模型与供应商配置'}
        </p>
      )}
    </div>
  )
}
