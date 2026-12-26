import { Button } from '@/admin/components/ui/button'

export function MaintenanceError() {
  return (
    <div className='h-svh'>
      <div className='m-auto flex h-full w-full flex-col items-center justify-center gap-2'>
        <h1 className='text-[7rem] leading-tight font-bold'>503</h1>
        <span className='font-medium'>系统维护中</span>
        <p className='text-center text-muted-foreground'>
          站点暂时不可用， <br /> 我们会尽快恢复访问。
        </p>
        <div className='mt-6 flex gap-4'>
          <Button
            variant='outline'
            onClick={() => window.location.reload()}
          >
            刷新重试
          </Button>
        </div>
      </div>
    </div>
  )
}
