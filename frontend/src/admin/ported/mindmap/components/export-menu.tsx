import type { RefObject } from 'react'
import {
  ChevronDown,
  ClipboardCopy,
  Download,
  FileImage,
  FileText,
} from 'lucide-react'
import { toast } from 'sonner'
import type { MindMapViewerHandle } from '@/admin/components/mind-map-viewer'
import { Button } from '@/admin/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'

interface MindMapExportMenuProps {
  handle: RefObject<MindMapViewerHandle | null>
  title: string
  summary?: string
  tags?: string
  disabled?: boolean
}

/**
 * 思维导图统一导出菜单:PNG 高清图 / Markdown 大纲文件 / 复制 Markdown 大纲。
 * 编辑器与只读弹窗共用。
 */
export function MindMapExportMenu({
  handle,
  title,
  summary,
  tags,
  disabled,
}: MindMapExportMenuProps) {
  const copyOutline = async () => {
    const text = handle.current?.getMarkdownOutline({ summary, tags }) ?? ''
    if (!text) {
      toast.error('导图尚未就绪')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success('已复制 Markdown 大纲')
    } catch {
      toast.error('复制失败,请改用「导出 Markdown 大纲」')
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          className='h-8 gap-1.5 rounded-lg px-2.5 text-xs shadow-none'
        >
          <Download className='size-3.5' />
          导出
          <ChevronDown className='size-3 text-muted-foreground' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-56'>
        <DropdownMenuItem
          onClick={() => void handle.current?.exportPng({ fileName: title })}
        >
          <FileImage className='size-4' />
          导出高清图片（PNG）
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            handle.current?.exportMarkdown({ fileName: title, summary, tags })
          }
        >
          <FileText className='size-4' />
          导出 Markdown 大纲（.md）
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copyOutline()}>
          <ClipboardCopy className='size-4' />
          复制 Markdown 大纲
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
