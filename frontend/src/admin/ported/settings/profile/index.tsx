import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuthStore } from '@/admin/compat/auth-store'
import { formatDate } from '@/admin/pw-lib/format'
import { updateProfileNickname, updateProfilePassword } from '@/admin/pw-api/user'
import { Avatar, AvatarFallback } from '@/admin/components/ui/avatar'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage,
} from '@/admin/components/ui/form'
import { ContentSection } from '../components/content-section'

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className='flex items-center justify-between py-2.5 text-sm'>
      <span className='text-muted-foreground'>{label}</span>
      <span className='font-medium'>{value}</span>
    </div>
  )
}

const nicknameSchema = z.object({
  nickName: z.string().trim().min(1, '昵称不能为空').max(30, '昵称长度不能超过 30'),
})
type NicknameValues = z.infer<typeof nicknameSchema>

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, '请输入旧密码'),
    newPassword: z.string().min(6, '新密码至少 6 位').max(64, '新密码过长（最多 64 位）'),
    confirmPassword: z.string().min(1, '请再次输入新密码'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
  })
type PasswordValues = z.infer<typeof passwordSchema>

export function SettingsProfile() {
  const user = useAuthStore((s) => s.auth.user)
  const setUser = useAuthStore((s) => s.auth.setUser)
  const queryClient = useQueryClient()
  const fallback = (user?.nickname ?? '?').slice(0, 1).toUpperCase()

  // ---- 改昵称 ----
  const nickForm = useForm<NicknameValues>({
    resolver: zodResolver(nicknameSchema),
    defaultValues: { nickName: user?.nickname ?? '' },
  })
  const prevUserRef = useRef(user?.nickname)
  useEffect(() => {
    // 登录信息加载/变化后同步表单初值
    if (user?.nickname && user.nickname !== prevUserRef.current) {
      prevUserRef.current = user.nickname
      nickForm.reset({ nickName: user.nickname })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.nickname])

  const nickMutation = useMutation({
    mutationFn: (values: NicknameValues) => updateProfileNickname(values.nickName),
    onSuccess: (_data, values) => {
      toast.success('昵称已更新')
      if (user) setUser({ ...user, nickname: values.nickName })
      // 刷新布局侧栏/头部显示的用户名
      void queryClient.invalidateQueries({ queryKey: ['admin-user-info'] })
    },
  })

  // ---- 改密码 ----
  const pwdForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { oldPassword: '', newPassword: '', confirmPassword: '' },
  })
  const pwdMutation = useMutation({
    mutationFn: (values: PasswordValues) =>
      updateProfilePassword(values.oldPassword, values.newPassword),
    onSuccess: () => {
      toast.success('密码已修改，下次登录请使用新密码')
      pwdForm.reset({ oldPassword: '', newPassword: '', confirmPassword: '' })
    },
  })

  return (
    <>
      <ContentSection
        title='个人信息'
        desc='当前登录账号的信息与昵称维护。'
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
        <Form {...nickForm}>
          <form
            onSubmit={nickForm.handleSubmit((values) => nickMutation.mutate(values))}
            className='mt-4 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-end'
          >
            <FormField
              control={nickForm.control}
              name='nickName'
              render={({ field }) => (
                <FormItem className='flex-1'>
                  <FormLabel>修改昵称</FormLabel>
                  <FormControl>
                    <Input placeholder='输入新昵称' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' disabled={nickMutation.isPending}>
              {nickMutation.isPending ? '保存中…' : '保存昵称'}
            </Button>
          </form>
        </Form>
        </>
      </ContentSection>

      <ContentSection
        title='修改密码'
        desc='修改后后台与场景工作台两侧同步生效。'
      >
        <Form {...pwdForm}>
          <form
            onSubmit={pwdForm.handleSubmit((values) => pwdMutation.mutate(values))}
            className='max-w-md space-y-4'
          >
            <FormField
              control={pwdForm.control}
              name='oldPassword'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>旧密码</FormLabel>
                  <FormControl>
                    <Input type='password' autoComplete='current-password' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={pwdForm.control}
              name='newPassword'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>新密码</FormLabel>
                  <FormControl>
                    <Input type='password' autoComplete='new-password' {...field} />
                  </FormControl>
                  <FormDescription>至少 6 位，建议字母与数字组合。</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={pwdForm.control}
              name='confirmPassword'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>确认新密码</FormLabel>
                  <FormControl>
                    <Input type='password' autoComplete='new-password' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' disabled={pwdMutation.isPending}>
              {pwdMutation.isPending ? '提交中…' : '确认修改'}
            </Button>
          </form>
        </Form>
      </ContentSection>
    </>
  )
}
