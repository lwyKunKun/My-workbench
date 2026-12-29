import { useState } from 'react'
import { Globe } from 'lucide-react'

/** 网站图标加载失败时的柔和底色（按域名稳定取色） */
const ICON_PALETTES = [
  'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
]

function hashText(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 网站图标：优先 favicon 图片（referrerPolicy 防防盗链），失败/无图标回退域名首字符色块 */
export function SiteIcon({
  favicon,
  domain,
  title,
  size = 'md',
}: {
  favicon: string
  domain: string
  title: string
  size?: 'md' | 'sm'
}) {
  const [failed, setFailed] = useState(false)
  const palette = ICON_PALETTES[hashText(domain || title) % ICON_PALETTES.length]
  const boxClass = size === 'md' ? 'size-9' : 'size-7'
  const letter = (domain || title || 'W').trim().charAt(0).toUpperCase()

  if (!favicon || failed) {
    return (
      <div
        className={`flex ${boxClass} shrink-0 items-center justify-center rounded-lg font-semibold ${size === 'md' ? 'text-sm' : 'text-xs'} ${palette}`}
        aria-hidden='true'
      >
        {letter || <Globe className='size-4' />}
      </div>
    )
  }
  return (
    <div className={`flex ${boxClass} shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-background p-1`}>
      <img
        src={favicon}
        alt=''
        referrerPolicy='no-referrer'
        loading='lazy'
        onError={() => setFailed(true)}
        className='size-full object-contain'
      />
    </div>
  )
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function formatFullTime(iso: string | null): string {
  if (!iso) return '从未打开'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '从未打开'
  return d.toLocaleString('zh-CN', { hour12: false })
}
