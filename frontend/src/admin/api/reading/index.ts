import { adminRequest } from '../client'
import type { Book, BookProgressParams, BookSaveParams } from './types'

/** 全部书籍（后端按最近更新倒序返回，前端本地筛选排序） */
export function listBooks() {
  return adminRequest<Book[]>('/life/reading/books')
}

export function createBook(data: BookSaveParams) {
  return adminRequest<Book>('/life/reading/books', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateBook(id: number, data: BookSaveParams) {
  return adminRequest<Book>(`/life/reading/books/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function updateBookProgress(id: number, data: BookProgressParams) {
  return adminRequest<Book>(`/life/reading/books/${id}/progress`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function deleteBook(id: number) {
  return adminRequest<void>(`/life/reading/books/${id}`, { method: 'DELETE' })
}

export * from './types'
