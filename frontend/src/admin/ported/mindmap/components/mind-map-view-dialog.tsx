import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@/admin/compat/router'
import { useQuery } from '@tanstack/react-query'
import {
  AlignCenter,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Scan,
  X,
} from 'lucide-react'
import { getMindMap } from '@/admin/pw-api/mindmap'
import type { MindMap } from '@/admin/pw-api/types'
import { formatMindMapTime } from '@/admin/ported/mindmap/lib'
import { splitTags } from '@/admin/pw-lib/tags'
import { cn } from '@/admin/pw-lib/utils'
import {
  MindMapViewer,
  type MindMapViewerHandle,
} from '@/admin/components/mind-map-viewer'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/admin/components/ui/tooltip'
import { MindMapExportMenu } from './export-menu'

interface MindMapViewDialogProps {
  map: MindMap | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * 工作台只读查看弹窗:大尺寸居中、可拖拽画布/滚轮缩放/展开收起,
 * 支持居中、适应画布、全屏、导出与「去控制台编辑」。
 */
export function MindMapViewDialog({
  map,
  open,
  onOpenChange,
}: MindMapViewDialogProps) {
  const navigate = useNavigate()
  const viewerRef = useRef<MindMapViewerHandle>(null)
  const fullscreenRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const detailQuery = useQuery({
    queryKey: ['mindmap', map?.id],
    queryFn: () => getMindMap(map?.id as number),
    enabled: open && map?.id != null,
    initialData: map ?? undefined,
  })

  const current = detailQuery.data ?? map
  const tags = splitTags(current?.tags)

  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement === fullscreenRef.current)
      window.setTimeout(() => viewerRef.current?.scaleFit(), 60)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const handleOpenChange = (next: boolean) => {
    if (!next && document.fullscreenElement) {
      void document.exitFullscreen()
    }
    onOpenChange(next)
  }

  const toggleFullscreen = async () => {
    const target = fullscreenRef.current
    if (!target) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await target.requestFullscreen()
      }
    } catch {
      // 浏览器拒绝全屏时保持当前尺寸
    }
  }

  const goEdit = () => {
    if (current?.id == null) return
    handleOpenChange(false)
    void navigate({
      to: '/mindmap/editor',
      search: { id: current.id },
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className='flex h-[86vh] w-[94vw] max-w-[1280px] flex-col gap-0 overflow-hidden rounded-xl border-border bg-white p-0 shadow-xl sm:max-w-[1280px] dark:bg-[#16161A]'
      >
        <DialogTitle className='sr-only'>
          {current?.title ?? '思维导图'}
        </DialogTitle>
        <DialogDescription className='sr-only'>
          只读查看思维导图，按 Esc 关闭
        </DialogDescription>

        <header className='flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-3'>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <h2 className='truncate text-sm font-medium text-foreground'>
                {current?.title ?? '思维导图'}
              </h2>
              <span className='font-mono text-[11px] text-muted-foreground'>
                {current?.nodeCount ?? 0} 节点 ·{' '}
                {formatMindMapTime(current?.updateTime)}
              </span>
            </div>
            {current?.summary && (
              <p className='mt-1 truncate text-xs text-muted-foreground'>
                {current.summary}
              </p>
            )}
            {tags.length > 0 && (
              <div className='mt-1.5 flex flex-wrap items-center gap-1.5'>
                {tags.slice(0, 6).map((tag) => (
                  <Badge
                    key={tag}
                    variant='outline'
                    className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                  >
                    #{tag}
                  </Badge>
                ))}
                {tags.length > 6 && (
                  <span className='text-[10px] text-muted-foreground'>
                    +{tags.length - 6}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className='flex shrink-0 items-center gap-1'>
            <ToolButton
              label='居中'
              onClick={() => viewerRef.current?.toCenter()}
            >
              <AlignCenter className='size-4' />
            </ToolButton>
            <ToolButton
              label='适应画布'
              onClick={() => viewerRef.current?.scaleFit()}
            >
              <Scan className='size-4' />
            </ToolButton>
            <ToolButton
              label={fullscreen ? '退出全屏' : '全屏'}
              onClick={() => void toggleFullscreen()}
            >
              {fullscreen ? (
                <Minimize2 className='size-4' />
              ) : (
                <Maximize2 className='size-4' />
              )}
            </ToolButton>
            <MindMapExportMenu
              handle={viewerRef}
              title={current?.title ?? '思维导图'}
              summary={current?.summary}
              tags={current?.tags}
              disabled={!ready}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-8 text-muted-foreground'
                  onClick={goEdit}
                  aria-label='去控制台编辑'
                >
                  <Pencil className='size-4' />
                </Button>
              </TooltipTrigger>
              <TooltipContent>去控制台编辑</TooltipContent>
            </Tooltip>
            <DialogClose asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-8 text-muted-foreground'
                aria-label='关闭'
              >
                <X className='size-4' />
              </Button>
            </DialogClose>
          </div>
        </header>

        <div
          ref={fullscreenRef}
          className={cn(
            'relative min-h-0 flex-1 overflow-hidden bg-background',
            fullscreen && 'h-screen w-screen'
          )}
        >
          {current?.mapData ? (
            <MindMapViewer
              key={current.id}
              ref={viewerRef}
              data={current.mapData}
              editable={false}
              onReady={() => setReady(true)}
              className='min-h-0'
            />
          ) : (
            <div className='flex h-full items-center justify-center'>
              <Loader2 className='size-5 animate-spin text-muted-foreground' />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-8 text-muted-foreground'
          onClick={onClick}
          aria-label={label}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
