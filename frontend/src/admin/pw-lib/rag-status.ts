/**
 * RAG 入库状态展示:状态点样式 + 完整说明 + 简短文案。
 * 适用于闪念/笔记、思维导图等带单条入库开关的记录。
 */
export interface RagStatusLike {
  ragSync?: string
  /** 思维导图等模块使用的字段名 */
  syncRag?: string
  ragStatus?: string
  ragError?: string
}

export function ragStatusMeta(item: RagStatusLike): {
  dotClassName: string
  label: string
  text: string
} {
  const syncEnabled = (item.ragSync ?? item.syncRag) === '1'
  if (!syncEnabled) {
    return {
      dotClassName: 'border border-zinc-300 bg-transparent dark:border-[#3A3A42]',
      label: '未入库,仅本地保存',
      text: '未入库',
    }
  }
  const status = item.ragStatus
  if (status === 'completed') {
    return {
      dotClassName: 'bg-emerald-500',
      label: '已同步知识库,可被 AI 检索',
      text: '已入库',
    }
  }
  if (status === 'failed') {
    return {
      dotClassName: 'bg-rose-500',
      label: `同步失败${item.ragError ? ':' + item.ragError : ''}(菜单里可重新同步)`,
      text: '同步失败',
    }
  }
  if (status === 'processing' || status === 'pending') {
    return {
      dotClassName: 'bg-amber-500 animate-pulse',
      label: '入库同步中…',
      text: '同步中',
    }
  }
  return {
    dotClassName: 'bg-zinc-300 dark:bg-[#3A3A42]',
    label: '等待同步',
    text: '等待同步',
  }
}
