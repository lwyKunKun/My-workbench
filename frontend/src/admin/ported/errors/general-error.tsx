import { useNavigate, useRouter } from '@/admin/compat/router'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'

type GeneralErrorProps = React.HTMLAttributes<HTMLDivElement> & {
  minimal?: boolean
}

export function GeneralError({
  className,
  minimal = false,
}: GeneralErrorProps) {
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className={cn('h-svh w-full', className)}>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center gap-2'>
        {!minimal && (
          <h1 className='text-[7rem] leading-tight font-bold'>500</h1>
        )}
        <span className='font-medium'>服务出了点问题</span>
        <p className='text-center text-muted-foreground'>
          给你带来的不便敬请谅解， <br /> 请稍后重试。
        </p>
        {!minimal && (
          <div className='mt-6 flex gap-4'>
            <Button variant='outline' onClick={() => history.go(-1)}>
              返回上页
            </Button>
            <Button onClick={() => navigate({ to: '/admin' })}>
              回到工作台
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
