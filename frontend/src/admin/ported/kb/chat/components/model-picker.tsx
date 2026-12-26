import type { AiRuntimeOptions } from '@/admin/pw-api/ai-models'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

interface ModelPickerProps {
  options: AiRuntimeOptions | undefined
  selectedModelId: number | undefined
  onModelChange: (modelId: number | undefined) => void
  disabled?: boolean
}

/**
 * 对话页临时模型选择器:默认跟随模型中心为「知识库问答」绑定的模型,
 * 选择其他模型只影响当前会话,不会改动功能默认。
 */
export function ModelPicker({
  options,
  selectedModelId,
  onModelChange,
  disabled,
}: ModelPickerProps) {
  const models = options?.models ?? []
  const defaultModel = models.find((m) => m.id === options?.defaultModelId)
  const otherModels = models.filter((m) => m.id !== options?.defaultModelId)
  const value =
    selectedModelId != null && otherModels.some((m) => m.id === selectedModelId)
      ? String(selectedModelId)
      : 'default'
  const loading = options == null
  const unavailable =
    options != null && !options.configured && otherModels.length === 0

  return (
    <Select
      value={value}
      onValueChange={(next) =>
        onModelChange(next === 'default' ? undefined : Number(next))
      }
      disabled={disabled || loading || unavailable}
    >
      <SelectTrigger
        className='h-7 w-auto max-w-[220px] gap-1 rounded-md border-transparent bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-0'
        title='本次会话临时切换模型,不会改变模型中心的功能默认'
      >
        <SelectValue
          placeholder={
            loading
              ? '加载模型…'
              : unavailable
                ? '未配置问答模型'
                : '跟随功能配置'
          }
        />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='default'>
          {defaultModel
            ? `默认 · ${defaultModel.displayName}`
            : '跟随功能配置（默认不可用）'}
        </SelectItem>
        {otherModels.map((model) => (
          <SelectItem key={model.id} value={String(model.id)}>
            {model.displayName}（{model.providerName}）
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
