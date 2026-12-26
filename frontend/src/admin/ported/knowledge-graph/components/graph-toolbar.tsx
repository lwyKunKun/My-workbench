import { Panel } from '@xyflow/react'
import { ChevronsDownUp, ChevronsUpDown, Maximize2, Plus } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'

interface GraphToolbarProps {
  hasCollapsed: boolean
  hasStages: boolean
  onFitView: () => void
  onToggleAll: () => void
  onAddStage: () => void
}

/** 画布右上角轻量工具条:居中重置、全部展开/收起、新增阶段 */
export function GraphToolbar({
  hasCollapsed,
  hasStages,
  onFitView,
  onToggleAll,
  onAddStage,
}: GraphToolbarProps) {
  return (
    <Panel position='top-right' className='m-3'>
      <div className='flex items-center gap-1 rounded-xl border border-zinc-200/90 bg-white/95 p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-18px_rgba(15,23,42,0.25)] backdrop-blur'>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
          onClick={onFitView}
        >
          <Maximize2 className='size-3.5' />
          居中重置
        </Button>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-8 gap-1.5 rounded-lg px-2.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
          disabled={!hasStages}
          onClick={onToggleAll}
        >
          {hasCollapsed ? (
            <ChevronsUpDown className='size-3.5' />
          ) : (
            <ChevronsDownUp className='size-3.5' />
          )}
          {hasCollapsed ? '全部展开' : '全部收起'}
        </Button>
        <div className='mx-0.5 h-5 w-px bg-zinc-200' aria-hidden />
        <Button
          type='button'
          size='sm'
          className='h-8 gap-1.5 rounded-lg bg-[#123c30] px-2.5 text-xs text-[#f7f3e8] shadow-none hover:bg-[#1b5141]'
          onClick={onAddStage}
        >
          <Plus className='size-3.5' />
          新增阶段
        </Button>
      </div>
    </Panel>
  )
}
