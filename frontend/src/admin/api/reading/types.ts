export type BookStatus = '想读' | '在读' | '已读完'

/** 阅读书架书目（PostgreSQL pw_book 真源） */
export interface Book {
  id: number
  title: string
  author: string
  status: BookStatus
  totalPage: number
  currentPage: number
  percent: number
  startDate: string | null
  endDate: string | null
  cover: string
  tags: string[]
  sourcePath: string | null
  updateTime: string
}

export interface BookSaveParams {
  title: string
  author?: string
  status?: BookStatus
  totalPage?: number
  currentPage?: number
  startDate?: string | null
  endDate?: string | null
  cover?: string
  tags?: string | string[]
}

export interface BookProgressParams {
  currentPage: number
  status?: BookStatus
}
