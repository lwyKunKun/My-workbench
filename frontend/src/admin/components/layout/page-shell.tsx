import { cn } from '@/admin/pw-lib/utils'
import { Header } from '@/admin/components/layout/header'
import { Main } from '@/admin/components/layout/main'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { Search } from '@/admin/components/search'
import { ThemeSwitch } from '@/admin/components/theme-switch'

type PageShellProps = {
  title: string
  description?: string
  /** 标题右侧的操作区(如"新增"按钮) */
  actions?: React.ReactNode
  /** 释放 Main 的 max-w-7xl 居中限宽,内容流式全宽(画廊/看板类页面用) */
  fluid?: boolean
  /** 标题区与 children 共用的限宽容器类名(如 max-w-5xl),用于让标题和内容边界对齐 */
  contentClassName?: string
  /** 是否渲染顶部工具栏(搜索/站内信/主题);由外层布局统一渲染时传 false 避免双工具栏 */
  toolbar?: boolean
  children: React.ReactNode
}

/**
 * 标准页面骨架:顶部工具栏(搜索/站内信/主题) + 标题区 + 内容。
 * 用户入口统一放在侧边栏底部,避免与顶部重复。
 */
export function PageShell({
  title,
  description,
  actions,
  fluid = false,
  contentClassName,
  toolbar = true,
  children,
}: PageShellProps) {
  const header = (
    <div className='flex flex-wrap items-end justify-between gap-2'>
      <div>
        <h2 className='text-2xl font-bold tracking-tight'>{title}</h2>
        {description && <p className='text-muted-foreground'>{description}</p>}
      </div>
      {actions}
    </div>
  )

  return (
    <>
      {toolbar && (
        <Header fixed>
          <Search className='me-auto' />
          <NoticeBell />
          <ThemeSwitch />
        </Header>
      )}

      <Main fluid={fluid} className='flex flex-1 flex-col gap-4 sm:gap-6'>
        {contentClassName ? (
          <div
            className={cn(
              'mx-auto flex w-full flex-1 flex-col gap-4 sm:gap-6',
              contentClassName
            )}
          >
            {header}
            {children}
          </div>
        ) : (
          <>
            {header}
            {children}
          </>
        )}
      </Main>
    </>
  )
}
