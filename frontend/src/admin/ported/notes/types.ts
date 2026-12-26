import type { NoteCollectionChapter } from '@/admin/pw-api/types'

/** 笔记页视图:全部笔记 / 专栏合集 */
export type NotesViewMode = 'all' | 'collections'

/** /notes 路由查询参数(URL 驱动阅读弹窗与专栏上下文) */
export interface NotesSearch {
  view?: NotesViewMode
  collection?: number
  note?: number
  edit?: boolean
}

export interface NotesSearchChangeOptions {
  replace?: boolean
}

/** 从专栏进入阅读时的上下文(目录条 + 上一章/下一章) */
export interface NoteReaderCollectionContext {
  collectionId: number
  collectionTitle: string
  chapters: NoteCollectionChapter[]
  currentIndex: number
  onNavigate: (noteId: number) => void
}
