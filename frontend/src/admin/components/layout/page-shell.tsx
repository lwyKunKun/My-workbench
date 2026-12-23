import { Header } from '@/admin/components/layout/header'
import { Main } from '@/admin/components/layout/main'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { Button } from '@/admin/components/ui/button'
import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type PageShellProps = {
  title: string
  description?: string
  actions?: React.ReactNode
  fluid?: boolean
  children: React.ReactNode
}

function ThemeToggle() {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  )
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('.admin-root')?.classList.toggle('dark', dark)
  }, [dark])
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-8"
      onClick={() => setDark((v) => !v)}
      aria-label="切换主题"
      type="button"
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  )
}

/**
 * 标准页面骨架（对齐 personal-work PageShell）：顶栏 + 标题区 + 内容。
 */
export function PageShell({ title, description, actions, fluid = false, children }: PageShellProps) {
  return (
    <>
      <Header fixed>
        <div className="ms-auto flex items-center gap-1">
          <NoticeBell />
          <ThemeToggle />
        </div>
      </Header>
      <Main fluid={fluid} className="flex flex-1 flex-col gap-4 text-foreground sm:gap-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">{title}</h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {/* 操作按钮：视觉上落在 children 首个筛选行（搜索栏）左下方 */}
        {actions ? (
          <div className="page-actions flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
        <div className="page-body min-h-0 flex-1 text-foreground">{children}</div>
      </Main>
    </>
  )
}
