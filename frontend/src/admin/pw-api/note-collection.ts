import type {
  NoteCollectionDetail,
  NoteCollectionSavePayload,
  NoteCollectionSummary,
} from '@/admin/pw-api/types'
import { request } from '@/admin/pw-api/client'

export function listNoteCollections() {
  return request<NoteCollectionSummary[]>({
    url: '/flash/collection/list',
    method: 'get',
  })
}

export function getNoteCollection(id: number) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${id}`,
    method: 'get',
  })
}

export function addNoteCollection(data: NoteCollectionSavePayload) {
  return request<NoteCollectionDetail>({
    url: '/flash/collection',
    method: 'post',
    data,
  })
}

export function updateNoteCollection(
  id: number,
  data: NoteCollectionSavePayload
) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${id}`,
    method: 'put',
    data,
  })
}

export function deleteNoteCollection(id: number) {
  return request<void>({
    url: `/flash/collection/${id}`,
    method: 'delete',
  })
}

export function addNoteCollectionItems(
  collectionId: number,
  noteIds: number[]
) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${collectionId}/items`,
    method: 'post',
    data: { noteIds },
  })
}

export function updateNoteCollectionItem(
  collectionId: number,
  itemId: number,
  chapterTitle: string | null
) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${collectionId}/items/${itemId}`,
    method: 'put',
    data: { chapterTitle },
  })
}

export function removeNoteCollectionItem(
  collectionId: number,
  itemId: number
) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${collectionId}/items/${itemId}`,
    method: 'delete',
  })
}

export function reorderNoteCollectionItems(
  collectionId: number,
  itemIds: number[]
) {
  return request<NoteCollectionDetail>({
    url: `/flash/collection/${collectionId}/items/order`,
    method: 'put',
    data: { itemIds },
  })
}
