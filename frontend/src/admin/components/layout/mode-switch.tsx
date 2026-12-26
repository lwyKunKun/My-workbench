import { Link } from '@/admin/compat/router'
import { LayoutDashboard, Settings } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'

const switchClassName =
  'h-8 gap-1.5 rounded-lg border-border bg-background px-2.5 text-xs font-medium text-muted-foreground shadow-none hover:border-primary/30 hover:bg-accent hover:text-accent-foreground'

interface ModeSwitchProps {
  /** 目标模式:workspace=回到对话工作台,console=进入系统控制台 */
  target: 'workspace' | 'console'
}

/** 工作台 / 控制台切换按钮(固定在页面右上角) */
export function ModeSwitch({ target }: ModeSwitchProps) {
  if (target === 'workspace') {
    return (
      <Button asChild variant='outline' size='sm' className={switchClassName}>
        <Link to='/' aria-label='返回工作台'>
          <LayoutDashboard className='size-3.5' />
          <span className='hidden sm:inline'>工作台</span>
        </Link>
      </Button>
    )
  }

  return (
    <Button asChild variant='outline' size='sm' className={switchClassName}>
      <Link to='/dashboard' aria-label='进入系统控制台'>
        <Settings className='size-3.5' />
        <span className='hidden sm:inline'>控制台</span>
      </Link>
    </Button>
  )
}
