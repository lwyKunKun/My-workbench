import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, ChevronRight } from 'lucide-react'
import { useNoticeStore } from '@/admin/stores/notice-store'
import { markModelReleasesRead } from '@/admin/pw-api/model-watch'
import { Button } from '@/admin/components/ui/button'
import { Separator } from '@/admin/components/ui/separator'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'

const noticeTypeMeta: Record<string, { label: string; badgeClass: string }> = {
  '1': {
    label: '通知',
    badgeClass:
      'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-400',
  },
  '2': {
    label: '公告',
    badgeClass:
      'bg-amber-500/10 text-amber-700 ring-amber-500/20 dark:text-amber-400',
  },
}

function formatTime(value?: string | number | Date | null): string {
  if (value == null || value === '') return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((startOfToday - startOfDay) / 86_400_000)
  if (diffDays === 0) return `今天 ${hm}`
  if (diffDays === 1) return `昨天 ${hm}`
  const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  if (d.getFullYear() === now.getFullYear()) return `${md} ${hm}`
  return `${d.getFullYear()}-${md} ${hm}`
}

/**
 * 站内信铃铛（对齐 personal-work notice-bell）：
 * 展示 WebSocket 推送的公告通知。打开铃铛不清未读；「全部已读」清本地计数。
 * 点击消息跳转通知公告页并自动打开该条详情弹窗（推送 title 与公告标题一致，按标题定位）。
 */
export function NoticeBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const items = useNoticeStore((s) => s.notice.items)
  const unread = useNoticeStore((s) => s.notice.unread)
  const online = useNoticeStore((s) => s.notice.online)
  const markAllRead = useNoticeStore((s) => s.notice.markAllRead)

  return (
    <>
      <Popover modal={false} open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant='ghost' size='icon' className='relative size-8' aria-label='站内信'>
            <Bell className='size-4' />
            {unread > 0 && (
              <span
                aria-hidden='true'
                className='absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white'
              >
                {unread > 99 ? '99+' : unread}
              </span>
            )}
            <span className='sr-only'>站内信</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align='end'
          className='w-[380px] max-w-[calc(100vw-2rem)] p-0'
        >
          <div className='flex items-center justify-between gap-2 px-4 py-3'>
            <div className='flex items-center gap-2'>
              <span className='text-sm font-semibold'>站内信</span>
              {unread > 0 && (
                <span className='rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium leading-none text-primary'>
                  {unread > 99 ? '99+' : unread} 条未读
                </span>
              )}
            </div>
            <div className='flex shrink-0 items-center gap-3'>
              {online > 0 && (
                <span
                  className='inline-flex items-center gap-1.5 text-[11px] text-muted-foreground'
                  title='当前 WebSocket 在线连接数'
                >
                  <span className='size-1.5 rounded-full bg-emerald-500' />
                  在线 {online}
                </span>
              )}
              {unread > 0 && (
                <button
                  type='button'
                  className='inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground'
                  onClick={() => {
                    markAllRead()
                    // 同步清除服务端模型上新未读，避免刷新后红点恢复
                    void markModelReleasesRead({ all: true }).catch(() => {})
                  }}
                >
                  <CheckCheck className='size-3.5' />
                  全部已读
                </button>
              )}
            </div>
          </div>
          <Separator />
          <div className='max-h-80 overflow-y-auto p-1.5'>
            {items.length === 0 ? (
              <div className='flex flex-col items-center gap-2 py-10 text-muted-foreground'>
                <Bell className='size-6 opacity-40' />
                <span className='text-xs'>暂无新消息</span>
              </div>
            ) : (
              items.map((n) => {
                const meta = noticeTypeMeta[n.noticeType] ?? noticeTypeMeta['1']
                return (
                  <div
                    key={n.id}
                    className='group cursor-pointer rounded-lg px-2.5 py-2.5 transition-colors hover:bg-muted'
                    onClick={() => {
                      setOpen(false)
                      navigate(`/admin/system/notice?title=${encodeURIComponent(n.title)}&open=1`)
                    }}
                  >
                    <div className='flex items-center gap-2'>
                      <span
                        className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium ring-1 ring-inset ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className='min-w-0 flex-1 truncate text-[13px] font-medium text-foreground'
                        title={n.title}
                      >
                        {n.title}
                      </span>
                      <ChevronRight className='size-3.5 shrink-0 text-muted-foreground/30 transition-all group-hover:translate-x-0.5 group-hover:text-muted-foreground' />
                    </div>
                    {n.content && (
                      <p className='mt-1.5 line-clamp-2 text-xs leading-5 text-muted-foreground'>
                        {n.content}
                      </p>
                    )}
                    <p className='mt-1 text-[11px] leading-4 text-muted-foreground/70'>
                      {formatTime(n.time)}
                    </p>
                  </div>
                )
              })
            )}
          </div>
          <Separator />
          <div className='p-1.5'>
            <Button
              asChild
              variant='ghost'
              size='sm'
              className='h-8 w-full text-xs text-muted-foreground hover:text-foreground'
            >
              <Link to='/admin/system/notice' onClick={() => setOpen(false)}>
                查看全部公告
              </Link>
            </Button>
          </div>
        </PopoverContent>
      </Popover>

    </>
  )
}
