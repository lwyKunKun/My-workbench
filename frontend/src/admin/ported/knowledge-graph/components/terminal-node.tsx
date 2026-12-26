import { Handle, Position } from '@xyflow/react'
import { TERMINAL_SIZE } from '../layout'

/** 主轴最底部的圆形终点节点(前端派生,不落库) */
export function TerminalNode() {
  return (
    <div
      className='relative flex items-center justify-center rounded-full bg-[#123c30] text-sm font-semibold text-[#f7f3e8] shadow-[0_6px_18px_-8px_rgba(18,60,48,0.55)] ring-4 ring-white'
      style={{ width: TERMINAL_SIZE, height: TERMINAL_SIZE }}
    >
      终
      <Handle
        type='target'
        position={Position.Top}
        id='top'
        className='kg-handle'
        isConnectable={false}
      />
    </div>
  )
}
