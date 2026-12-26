import { formatDate } from '@/admin/pw-lib/format'

/** 列表/卡片时间:YYYY-MM-DD HH:mm */
export function formatRepoTime(value?: string): string {
  if (!value) return '-'
  return formatDate(value).slice(0, 16)
}
