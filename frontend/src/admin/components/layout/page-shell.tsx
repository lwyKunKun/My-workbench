import { SearchIcon } from 'lucide-react'
import { cn } from '@/admin/pw-lib/utils'
import { Header } from '@/admin/components/layout/header'
import { Main } from '@/admin/components/layout/main'
import { NoticeBell } from '@/admin/components/layout/notice-bell'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { useSearch } from '@/admin/context/search-provider'
import { Button } from '@/admin/components/ui/button'

type PageShellProps = {
  title: string
  description?: string
  /** 标题右侧的操作区(如"新增"按钮) */
  actions?: React.ReactNode
  /** 释放 Main 的 max-w-7xl 居中限宽,内容流式全宽(画廊/看板类页面用) */
  fluid?: boolean
  /** 标题区与 children 共用的限宽容器类名(如 max-w-5xl),用于让标题和内容边界对齐 */
  contentClassName?: string
  /** 是否渲染顶部工具栏(站内信/主题/搜索);由外层布局统一渲染时传 false 避免双工具栏 */
  toolbar?: boolean
  children: React.ReactNode
}

/**
 * 标准页面骨架：顶栏左侧为小字号页面标题+描述，右侧为
 * 搜索图标(⌘K)/站内信/主题；操作按钮保留在内容区顶部右对齐。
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
  const { setOpen } = useSearch()

  return (
    <>
      {toolbar && (
        <Header fixed>
          {/* 页面标题移入顶栏（原搜索栏位置），小字号 */}
          <div className='min-w-0 flex-1'>
            <h1 className='truncate text-sm leading-5 font-semibold tracking-tight'>
              {title}
            </h1>
            {description && (
              <p className='truncate text-xs leading-4 text-muted-foreground'>
                {description}
              </p>
            )}
          </div>
          <div className='ms-auto flex shrink-0 items-center gap-1'>
            <Button
              variant='ghost'
              size='icon'
              className='size-8'
              aria-keyshortcuts='Meta+K Control+K'
              aria-label='搜索'
              title='搜索 (⌘K)'
              onClick={() => setOpen(true)}
            >
              <SearchIcon className='size-4' />
            </Button>
            <NoticeBell />
            <ThemeSwitch />
          </div>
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
            {actions && (
              <div className='flex flex-wrap items-center justify-end gap-2'>
                {actions}
              </div>
            )}
            {children}
          </div>
        ) : (
          <>
            {actions && (
              <div className='flex flex-wrap items-center justify-end gap-2'>
                {actions}
              </div>
            )}
            {children}
          </>
        )}
      </Main>
    </>
  )
}
