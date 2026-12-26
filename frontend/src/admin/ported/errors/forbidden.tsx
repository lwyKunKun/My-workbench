import { useNavigate, useRouter } from '@/admin/compat/router'
import { Button } from '@/admin/components/ui/button'

export function ForbiddenError() {
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='h-svh'>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center gap-2'>
        <h1 className='text-[7rem] leading-tight font-bold'>403</h1>
        <span className='font-medium'>没有访问权限</span>
        <p className='text-center text-muted-foreground'>
          当前账号没有查看该资源所需的权限 <br /> 请联系管理员授权。
        </p>
        <div className='mt-6 flex gap-4'>
          <Button variant='outline' onClick={() => history.go(-1)}>
            返回上页
          </Button>
          <Button onClick={() => navigate({ to: '/admin' })}>
            回到工作台
          </Button>
        </div>
      </div>
    </div>
  )
}
