import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Separator } from '@/admin/components/ui/separator'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'

type HeaderProps = React.HTMLAttributes<HTMLElement> & {
  fixed?: boolean
}

export function Header({ className, fixed, children, ...props }: HeaderProps) {
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    const onScroll = () => {
      setOffset(document.body.scrollTop || document.documentElement.scrollTop)
    }
    document.addEventListener('scroll', onScroll, { passive: true })
    return () => document.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'z-50 h-14',
        fixed && 'header-fixed peer/header sticky top-0 w-[inherit] bg-background/80 backdrop-blur-md',
        offset > 10 && fixed ? 'shadow-sm border-b border-border' : 'shadow-none',
        className
      )}
      {...props}
    >
      <div className={cn('relative flex h-full items-center gap-3 px-4 sm:gap-4')}>
        <SidebarTrigger variant="outline" className="max-md:scale-100" />
        <Separator orientation="vertical" className="h-6" />
        {children}
      </div>
    </header>
  )
}
