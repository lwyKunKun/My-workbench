import { useEffect, useMemo, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { addUser, getUser, updateUser } from '@/admin/pw-api/user'
import type { UserVo } from '@/admin/pw-api/types'
import { sexText } from '@/admin/pw-lib/format'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/admin/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Textarea } from '@/admin/components/ui/textarea'

interface UserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑目标,null 表示新增 */
  user: UserVo | null
}

const createSchema = (isEdit: boolean) =>
  z.object({
    userName: z
      .string()
      .regex(/^[A-Za-z0-9_-]{2,30}$/, '仅支持 2-30 位字母、数字、下划线或中划线'),
    nickName: z.string().min(1, '请输入用户昵称').max(30, '昵称过长'),
    password: isEdit
      ? z.string().optional()
      : z.string().min(6, '密码长度至少 6 个字符').max(20, '密码过长'),
    email: z
      .string()
      .max(50, '邮箱地址过长')
      .email('邮箱格式不正确')
      .or(z.literal(''))
      .optional(),
    phonenumber: z
      .string()
      .regex(/^1\d{10}$/, '请输入 11 位手机号'),
    sex: z.enum(['0', '1', '2']).optional(),
    status: z.enum(['0', '1']).optional(),
    remark: z.string().max(500, '备注过长').optional(),
  })

export function UserDialog({ open, onOpenChange, user }: UserDialogProps) {
  const isEdit = !!user
  const queryClient = useQueryClient()
  const schema = useMemo(() => createSchema(isEdit), [isEdit])

  // 编辑时拉取完整信息
  const { data: detail } = useQuery({
    queryKey: ['user', user?.userId],
    queryFn: () => getUser(user!.userId),
    enabled: open && isEdit,
  })

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })

  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detail && !user) return
    if (!justOpened && form.formState.isDirty) return
    const source = isEdit ? (detail ?? user) : null
    form.reset({
      userName: source?.userName ?? '',
      nickName: source?.nickName ?? '',
      password: '',
      email: source?.email ?? '',
      phonenumber: source?.phonenumber ?? '',
      sex: (source?.sex ?? '0') as '0' | '1' | '2',
      status: (source?.status ?? '0') as '0' | '1',
      remark: source?.remark ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, detail, user, isEdit])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload = {
        userName: values.userName,
        nickName: values.nickName,
        email: values.email ?? '',
        phonenumber: values.phonenumber ?? '',
        sex: values.sex,
        status: values.status,
        remark: values.remark,
      }
      return isEdit
        ? updateUser({ userId: user!.userId, ...payload })
        : addUser({ ...payload, password: values.password! })
    },
    onSuccess: () => {
      // 同时失效列表与单用户详情缓存，保证下次打开立即看到最新值
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['user'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改用户' : '新增用户'}</DialogTitle>
          <DialogDescription>
            {isEdit ? `正在修改 ${user?.userName}` : '创建一个新的系统用户'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='userName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>用户名称</FormLabel>
                    <FormControl>
                      <Input placeholder='登录账号' disabled={isEdit} {...field} />
                    </FormControl>
                    {isEdit && (
                      <FormDescription>登录账号创建后不可修改</FormDescription>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='nickName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>用户昵称</FormLabel>
                    <FormControl>
                      <Input placeholder='显示名称' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {!isEdit && (
              <FormField
                control={form.control}
                name='password'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>登录密码</FormLabel>
                    <FormControl>
                      <Input type='password' placeholder='请输入登录密码' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='phonenumber'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>手机号码</FormLabel>
                    <FormControl>
                      <Input placeholder='11 位手机号' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='email'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>邮箱</FormLabel>
                    <FormControl>
                      <Input placeholder='user@example.com' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='sex'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>性别</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder='请选择' />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Object.entries(sexText).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='status'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>状态</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='0' id='user-status-0' />
                        <label htmlFor='user-status-0' className='text-sm cursor-pointer'>
                          正常
                        </label>
                      </div>
                      <div className='flex items-center gap-1.5'>
                        <RadioGroupItem value='1' id='user-status-1' />
                        <label htmlFor='user-status-1' className='text-sm cursor-pointer'>
                          停用
                        </label>
                      </div>
                    </RadioGroup>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name='remark'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>备注</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder='选填' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='flex justify-end gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
                disabled={mutation.isPending}
              >
                取消
              </Button>
              <Button type='submit' disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className='animate-spin' />}
                确定
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
