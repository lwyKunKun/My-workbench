import { useAuthStore } from '@/admin/compat/auth-store'
import { formatDate } from '@/admin/pw-lib/format'
import { Avatar, AvatarFallback } from '@/admin/components/ui/avatar'
import { ContentSection } from '../components/content-section'

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className='flex items-center justify-between py-2.5 text-sm'>
      <span className='text-muted-foreground'>{label}</span>
      <span className='font-medium'>{value}</span>
    </div>
  )
}

/**
 * 个人信息(只读):当前后端未提供资料修改接口
 */
export function SettingsProfile() {
  const user = useAuthStore((s) => s.auth.user)
  const fallback = (user?.nickname ?? '?').slice(0, 1).toUpperCase()

  return (
    <ContentSection
      title='个人信息'
      desc='当前登录账号的信息(只读展示)。'
    >
      <>
        <div className='flex items-center gap-4 pb-4'>
          <Avatar className='size-14'>
            <AvatarFallback className='text-xl'>{fallback}</AvatarFallback>
          </Avatar>
          <div>
            <p className='font-medium'>{user?.nickname ?? '-'}</p>
            <p className='text-sm text-muted-foreground'>{user?.username ?? '-'}</p>
          </div>
        </div>
        <div className='divide-y rounded-lg border px-4'>
          <InfoRow label='用户编号' value={user?.userId ?? '-'} />
          <InfoRow label='登录账号' value={user?.username ?? '-'} />
          <InfoRow label='用户昵称' value={user?.nickname ?? '-'} />
          <InfoRow
            label='登录 IP'
            value={<span className='font-mono text-xs'>{user?.loginIp ?? '-'}</span>}
          />
          <InfoRow label='登录时间' value={formatDate(user?.loginTime)} />
        </div>
      </>
    </ContentSection>
  )
}
