import { Handle, Position, type NodeProps } from '@xyflow/react'
import { ChevronDown, ChevronUp, FileText, Link2, Unlink } from 'lucide-react'
import {
  BRANCH_HEIGHT,
  BRANCH_WIDTH,
  MAIN_HEIGHT,
  MAIN_WIDTH,
  type KnowledgeFlowNode,
  type KnowledgeNodeData,
} from '../layout'

function FoldControl({ data }: { data: KnowledgeNodeData }) {
  if (!data.hasChildren) {
    return <div className='h-7' aria-hidden />
  }
  const label = data.collapsed
    ? `展开被收起的 ${data.hiddenCount} 个后代`
    : '收起分支'
  return (
    <button
      type='button'
      className='nodrag nopan -ml-2 inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:outline-none'
      aria-label={label}
      aria-expanded={!data.collapsed}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        data.onToggleCollapse?.(data.nodeId)
      }}
    >
      {data.collapsed ? (
        <ChevronDown className='size-3.5' />
      ) : (
        <ChevronUp className='size-3.5' />
      )}
      <span>{data.collapsed ? `${data.hiddenCount} 项` : '收起'}</span>
    </button>
  )
}

function FoldRow({ data }: { data: KnowledgeNodeData }) {
  return (
    <div className='mt-auto flex h-7 items-center'>
      <FoldControl data={data} />
    </div>
  )
}

function LinkedNoteBadge({
  missing,
  title,
}: {
  missing?: boolean
  title?: string | null
}) {
  return (
    <span
      title={
        missing
          ? '关联笔记已删除'
          : title
            ? `关联笔记：${title}`
            : '关联笔记'
      }
      aria-label={missing ? '关联笔记已删除' : '关联笔记'}
      className='inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-400'
    >
      {missing ? (
        <Unlink className='size-3' strokeWidth={1.75} />
      ) : (
        <Link2 className='size-3' strokeWidth={1.75} />
      )}
    </span>
  )
}

/** 弱关联 Wiki 徽标（路径引用，非合并存储） */
function WikiPathBadge({
  missing,
  path,
}: {
  missing?: boolean
  path?: string | null
}) {
  return (
    <span
      title={
        missing
          ? `Wiki 路径失效：${path ?? ''}`
          : path
            ? `弱关联 Wiki：${path}`
            : '弱关联 Wiki'
      }
      aria-label={missing ? 'Wiki 路径失效' : '弱关联 Wiki'}
      className={
        missing
          ? 'inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-400'
          : 'inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-sky-500'
      }
    >
      <FileText className='size-3' strokeWidth={1.75} />
    </span>
  )
}

/**
 * 主轴阶段节点与侧边分支节点共用的自定义卡片:
 * - 纯白圆角卡片、极浅边框、柔和投影,无渐变;
 * - 阶段顶部居中深墨绿胶囊徽章;分支左上角灰色小分类标签;
 * - 标题单行截断 + 摘要两行截断 + 底部左侧折叠/展开按钮。
 */
export function KnowledgeCardNode({ data }: NodeProps<KnowledgeFlowNode>) {
  const linked = data.node?.noteMode === 'LINK'
  const linkedMissing = linked && data.node?.linkedNoteExists === false
  const linkedTitle = data.node?.linkedNoteTitle
  const wikiLinked = Boolean(data.node?.wikiPath)
  const wikiMissing = wikiLinked && data.node?.wikiPathExists === false
  const wikiPath = data.node?.wikiPath

  if (data.kind === 'branch') {
    return (
      <div
        className='relative shrink-0'
        style={{ width: BRANCH_WIDTH, height: BRANCH_HEIGHT }}
      >
        <div className='flex h-full flex-col rounded-xl border border-zinc-200/90 bg-white px-4 pt-3.5 pb-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-18px_rgba(15,23,42,0.22)]'>
          <div className='flex items-center justify-between gap-2'>
            <span className='truncate text-[10px] leading-4 font-medium tracking-[0.14em] text-zinc-400 uppercase'>
              {data.category || '分支'}
            </span>
            <span className='flex shrink-0 items-center gap-0.5'>
              {wikiLinked && (
                <WikiPathBadge missing={wikiMissing} path={wikiPath} />
              )}
              {linked && (
                <LinkedNoteBadge missing={linkedMissing} title={linkedTitle} />
              )}
            </span>
          </div>
          <h4 className='mt-1 truncate text-[15px] leading-5 font-semibold tracking-tight text-zinc-900'>
            {data.title}
          </h4>
          <p className='mt-1 line-clamp-2 text-xs leading-[18px] text-zinc-500'>
            {data.summary}
          </p>
          <FoldRow data={data} />
        </div>

        {data.side === 'left' ? (
          <>
            <Handle
              type='source'
              position={Position.Left}
              id='source-left'
              className='kg-handle'
              isConnectable={false}
            />
            <Handle
              type='target'
              position={Position.Right}
              id='target-right'
              className='kg-handle'
              isConnectable={false}
            />
          </>
        ) : (
          <>
            <Handle
              type='source'
              position={Position.Right}
              id='source-right'
              className='kg-handle'
              isConnectable={false}
            />
            <Handle
              type='target'
              position={Position.Left}
              id='target-left'
              className='kg-handle'
              isConnectable={false}
            />
          </>
        )}
      </div>
    )
  }

  const badgeText =
    data.badgeText?.trim() || `第 ${(data.stageIndex ?? 0) + 1} 阶段`

  return (
    <div
      className='relative shrink-0'
      style={{ width: MAIN_WIDTH, height: MAIN_HEIGHT }}
    >
      <div className='absolute top-0 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#123c30] px-3 py-1 text-[11px] leading-4 font-semibold tracking-[0.08em] whitespace-nowrap text-[#f7f3e8] shadow-[0_4px_12px_rgba(18,60,48,0.18)]'>
        {badgeText}
      </div>
      <div className='flex h-full flex-col rounded-xl border border-zinc-200/90 bg-white px-5 pt-5 pb-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.24)]'>
        <div className='flex items-start justify-between gap-2'>
          <h3 className='min-w-0 flex-1 truncate text-base leading-6 font-semibold tracking-tight text-zinc-900'>
            {data.title}
          </h3>
          <span className='flex shrink-0 items-center gap-0.5'>
            {wikiLinked && (
              <WikiPathBadge missing={wikiMissing} path={wikiPath} />
            )}
            {linked && (
              <LinkedNoteBadge missing={linkedMissing} title={linkedTitle} />
            )}
          </span>
        </div>
        <p className='mt-2 line-clamp-2 text-[13px] leading-5 text-zinc-500'>
          {data.summary}
        </p>
        <FoldRow data={data} />
      </div>

      <Handle
        type='target'
        position={Position.Top}
        id='top'
        className='kg-handle'
        isConnectable={false}
      />
      <Handle
        type='source'
        position={Position.Bottom}
        id='bottom'
        className='kg-handle'
        isConnectable={false}
      />
      <Handle
        type='source'
        position={Position.Left}
        id='source-left'
        className='kg-handle'
        isConnectable={false}
      />
      <Handle
        type='source'
        position={Position.Right}
        id='source-right'
        className='kg-handle'
        isConnectable={false}
      />
    </div>
  )
}
