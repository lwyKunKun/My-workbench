import { Link, useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useNoticeStore } from '@/admin/stores/notice-store'
import { Button } from '@/admin/components/ui/button'
import { Separator } from '@/admin/components/ui/separator'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/admin/components/ui/popover'

const noticeTypeText: Record<string, string> = {
  '1': '通知',
  '2': '公告',
}

function formatDate(value?: string | number | Date | null): string {
  if (value == null || value === '') return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

/**
 * 站内信铃铛（对齐 personal-work notice-bell）：
 * 展示 WebSocket 推送的公告通知。打开铃铛不清未读；「全部已读」清本地计数。
 * 点击消息跳转通知公告页。
 */
export function NoticeBell() {
  const navigate = useNavigate()
  const items = useNoticeStore((s) => s.notice.items)
  const unread = useNoticeStore((s) => s.notice.unread)
  const online = useNoticeStore((s) => s.notice.online)
  const markAllRead = useNoticeStore((s) => s.notice.markAllRead)

  return (
    <Popover modal={false}>
      <PopoverTrigger asChild>
        <Button variant='ghost' size='icon' className='relative size-8'>
          <Bell className='size-4' />
          {unread > 0 && (
            <span className='absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white'>
              {unread > 99 ? '99+' : unread}
            </span>
          )}
          <span className='sr-only'>站内信</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 p-0'>
        <div className='flex items-center justify-between px-3 py-2 text-sm font-medium'>
          <span>站内信</span>
          <div className='flex items-center gap-2'>
            {online > 0 && (
              <span className='text-xs font-normal text-muted-foreground'>
                当前在线 {online}
              </span>
            )}
            {unread > 0 && (
              <button
                type='button'
                className='text-xs font-normal text-muted-foreground transition-colors hover:text-foreground'
                onClick={markAllRead}
              >
                全部已读
              </button>
            )}
          </div>
        </div>
        <Separator />
        <div className='max-h-72 overflow-y-auto'>
          {items.length === 0 ? (
            <div className='px-3 py-8 text-center text-sm text-muted-foreground'>
              暂无新消息
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className='cursor-pointer border-b px-3 py-2 transition-colors last:border-b-0 hover:bg-muted/40'
                onClick={() => navigate('/admin/system/notice')}
              >
                <div className='flex items-center gap-2'>
                  <span
                    className={
                      n.noticeType === '2'
                        ? 'rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-400'
                        : 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    {noticeTypeText[n.noticeType] ?? '通知'}
                  </span>
                  <span className='truncate text-sm font-medium'>{n.title}</span>
                </div>
                {n.content && (
                  <p className='mt-1 line-clamp-2 text-xs text-muted-foreground'>
                    {n.content}
                  </p>
                )}
                <p className='mt-1 text-xs text-muted-foreground'>
                  {formatDate(n.time)}
                </p>
              </div>
            ))
          )}
        </div>
        <Separator />
        <div className='p-1'>
          <Button asChild variant='ghost' size='sm' className='w-full text-xs'>
            <Link to='/admin/system/notice'>查看全部公告</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
