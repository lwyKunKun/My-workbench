import React from 'react'
import { useNavigate } from '@/admin/compat/router'
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ChevronRight,
  Eraser,
  FileCode2,
  FileText,
  FolderGit2,
  Laptop,
  ListTodo,
  Moon,
  Network,
  Settings2,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { useSearch } from '@/admin/context/search-provider'
import { useTheme } from '@/admin/context/theme-provider'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/admin/components/ui/command'
import { useSidebarData } from './layout/data/sidebar-data'
import { ScrollArea } from './ui/scroll-area'

export function CommandMenu() {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { open, setOpen } = useSearch()
  const data = useSidebarData()
  const clearContext = useWorkspaceStore((s) => s.workspace.clearContext)
  const openTool = useWorkspaceStore((s) => s.workspace.openTool)

  const runCommand = React.useCallback(
    (command: () => unknown) => {
      setOpen(false)
      command()
    },
    [setOpen]
  )

  const goWorkspace = (tool?: 'kb' | 'prompt' | 'dev') => {
    if (tool) openTool(tool)
    void navigate({ to: '/' })
  }

  return (
    <CommandDialog modal open={open} onOpenChange={setOpen}>
      <CommandInput placeholder='输入命令或搜索...' />
      <CommandList>
        <ScrollArea type='hover' className='h-72 pe-1'>
          <CommandEmpty>未找到结果</CommandEmpty>
          <CommandGroup heading='工作台'>
            <CommandItem
              value='清空上下文 工作台'
              onSelect={() =>
                runCommand(() => {
                  clearContext()
                  goWorkspace()
                })
              }
            >
              <Eraser />
              <span>清空上下文</span>
            </CommandItem>
            <CommandItem
              value='今日 概览 待办 动态'
              onSelect={() => runCommand(() => void navigate({ to: '/today' }))}
            >
              <CalendarCheck />
              <span>今日</span>
            </CommandItem>
            <CommandItem
              value='待办 任务 提醒'
              onSelect={() => runCommand(() => void navigate({ to: '/tasks' }))}
            >
              <ListTodo />
              <span>待办</span>
            </CommandItem>
            <CommandItem
              value='闪念 速记'
              onSelect={() => runCommand(() => void navigate({ to: '/flash' }))}
            >
              <Zap />
              <span>闪念</span>
            </CommandItem>
            <CommandItem
              value='笔记 沉淀'
              onSelect={() => runCommand(() => void navigate({ to: '/notes' }))}
            >
              <FileText />
              <span>笔记</span>
            </CommandItem>
            <CommandItem
              value='思维导图 导图 复习'
              onSelect={() =>
                runCommand(() => void navigate({ to: '/mindmaps' }))
              }
            >
              <Network />
              <span>思维导图</span>
            </CommandItem>
            <CommandItem
              value='GitHub 项目 仓库 README'
              onSelect={() =>
                runCommand(() => void navigate({ to: '/repos' }))
              }
            >
              <FolderGit2 />
              <span>GitHub 项目</span>
            </CommandItem>
            <CommandItem
              value='知识库空间与文档'
              onSelect={() => runCommand(() => goWorkspace('kb'))}
            >
              <BookOpen />
              <span>知识库空间与文档</span>
            </CommandItem>
            <CommandItem
              value='提示词库'
              onSelect={() => runCommand(() => goWorkspace('prompt'))}
            >
              <Sparkles />
              <span>提示词库</span>
            </CommandItem>
            <CommandItem
              value='开发模板 工具收藏'
              onSelect={() => runCommand(() => goWorkspace('dev'))}
            >
              <FileCode2 />
              <span>开发模板 / 工具收藏</span>
            </CommandItem>
            <CommandItem
              value='系统控制台 后台管理'
              onSelect={() => runCommand(() => navigate({ to: '/dashboard' }))}
            >
              <Settings2 />
              <span>系统控制台</span>
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          {data.navGroups.map((group) => (
            <CommandGroup key={group.title} heading={group.title}>
              {group.items.map((navItem, i) => {
                if ('url' in navItem && navItem.url)
                  return (
                    <CommandItem
                      key={`${navItem.url}-${i}`}
                      value={navItem.title}
                      onSelect={() => {
                        runCommand(() => navigate({ to: navItem.url }))
                      }}
                    >
                      <div className='flex size-4 items-center justify-center'>
                        <ArrowRight className='size-2 text-muted-foreground/80' />
                      </div>
                      {navItem.title}
                    </CommandItem>
                  )

                return 'items' in navItem
                  ? navItem.items?.map((subItem, si) => (
                      <CommandItem
                        key={`${navItem.title}-${subItem.url}-${si}`}
                        value={`${navItem.title}-${subItem.url}`}
                        onSelect={() => {
                          runCommand(() => navigate({ to: subItem.url }))
                        }}
                      >
                        <div className='flex size-4 items-center justify-center'>
                          <ArrowRight className='size-2 text-muted-foreground/80' />
                        </div>
                        {navItem.title} <ChevronRight /> {subItem.title}
                      </CommandItem>
                    ))
                  : null
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading='主题'>
            <CommandItem onSelect={() => runCommand(() => setTheme('light'))}>
              <Sun /> <span>浅色</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('dark'))}>
              <Moon className='scale-90' />
              <span>深色</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('system'))}>
              <Laptop />
              <span>跟随系统</span>
            </CommandItem>
          </CommandGroup>
        </ScrollArea>
      </CommandList>
    </CommandDialog>
  )
}
