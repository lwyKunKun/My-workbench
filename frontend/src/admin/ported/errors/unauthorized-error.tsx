import { useNavigate, useRouter } from '@/admin/compat/router'
import { Button } from '@/admin/components/ui/button'

export function UnauthorizedError() {
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='h-svh'>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center gap-2'>
        <h1 className='text-[7rem] leading-tight font-bold'>401</h1>
        <span className='font-medium'>未登录或登录已失效</span>
        <p className='text-center text-muted-foreground'>
          请使用有效账号重新登录后 <br /> 再访问该资源。
        </p>
        <div className='mt-6 flex gap-4'>
          <Button variant='outline' onClick={() => history.go(-1)}>
            返回上页
          </Button>
          <Button onClick={() => navigate({ to: '/admin/login' })}>
            去登录
          </Button>
        </div>
      </div>
    </div>
  )
}
