/**
 * AI 绘画任务展示辅助:状态元数据(低饱和语义色)、尺寸宽高比解析、时间格式化。
 */
import type { ImageTask } from '@/admin/pw-api/imagegen'

/** 工作台跨页回填参数(画廊「做同款」/「设为参考图」经 URL 携带) */
export interface WorkspaceSearch {
  prompt?: string
  size?: string
  modelId?: number
  /** 回填参考图槽(做同款时为原任务参考图) */
  refKey?: string
  /** 仅设参考图(不做同款) */
  setRefKey?: string
}

export function taskStatusMeta(status: string): {
  dotClassName: string
  text: string
} {
  if (status === 'success') {
    return { dotClassName: 'bg-emerald-500', text: '已完成' }
  }
  if (status === 'failed') {
    return { dotClassName: 'bg-rose-500', text: '失败' }
  }
  if (status === 'pending' || status === 'processing') {
    return {
      dotClassName: 'bg-amber-500 animate-pulse',
      text: status === 'pending' ? '排队中' : '生成中',
    }
  }
  return { dotClassName: 'bg-zinc-300 dark:bg-[#3A3A42]', text: '等待中' }
}

/** 任务是否仍在进行中(用于轮询判定) */
export function isRunningStatus(status?: string): boolean {
  return status === 'pending' || status === 'processing'
}

/**
 * 尺寸白名单值 → CSS aspect-ratio(占位框防布局跳动)。
 * '1024x1024' → '1024 / 1024';'16:9' → '16 / 9';'1K/2K/auto' 等档位回退 1 / 1。
 */
export function sizeAspectRatio(size?: string): string {
  if (!size) return '1 / 1'
  const ratio = size.trim().match(/^(\d{1,2}):(\d{1,2})$/)
  if (ratio) return `${ratio[1]} / ${ratio[2]}`
  const pixels = size.trim().match(/^(\d{2,5})x(\d{2,5})$/)
  if (pixels) {
    const w = Number(pixels[1])
    const h = Number(pixels[2])
    if (w > 0 && h > 0) return `${w} / ${h}`
  }
  return '1 / 1'
}

/** 后端 LocalDateTime('yyyy-MM-dd HH:mm:ss') → 'MM-dd HH:mm' */
export function formatTaskTime(time?: string): string {
  if (!time) return '-'
  const date = new Date(time.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return time
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 解析模型尺寸白名单(去空格去空) */
export function splitSizes(sizes?: string): string[] {
  if (!sizes) return []
  return sizes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export type { ImageTask }
