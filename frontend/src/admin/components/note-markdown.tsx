import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@/admin/compat/router'
import { getFlashNoteRefs } from '@/admin/pw-api/flash'
import type { LinkPreviewData } from '@/admin/pw-api/types'
import { extractNoteLinkIds } from '@/admin/pw-lib/note-links'
import {
  MarkdownViewer,
  type NoteLinkRefInfo,
} from '@/admin/components/markdown-viewer'

interface NoteMarkdownProps {
  content: string
  className?: string
  linkPreviews?: Record<string, LinkPreviewData>
  /** 覆盖默认跳转(默认导航到 /notes?note={id}) */
  onOpenNote?: (noteId: number) => void
}

/**
 * 笔记 Markdown 渲染:自动解析正文双链并批量解析目标最新标题/存在状态。
 * 笔记删除后由 refs 返回 exists=false,渲染为灰色删除线。
 */
export function NoteMarkdown({
  content,
  className,
  linkPreviews,
  onOpenNote,
}: NoteMarkdownProps) {
  const navigate = useNavigate()
  const ids = useMemo(() => extractNoteLinkIds(content), [content])

  const refsQuery = useQuery({
    queryKey: ['noteRefs', ids],
    queryFn: () => getFlashNoteRefs(ids),
    enabled: ids.length > 0,
    staleTime: 30_000,
  })

  const noteRefs = useMemo(() => {
    const map: Record<number, NoteLinkRefInfo> = {}
    for (const ref of refsQuery.data ?? []) {
      map[ref.id] = { exists: ref.exists, title: ref.title }
    }
    return map
  }, [refsQuery.data])

  const handleOpen = (noteId: number) => {
    if (onOpenNote) {
      onOpenNote(noteId)
      return
    }
    void navigate({ to: '/notes', search: { note: noteId } })
  }

  return (
    <MarkdownViewer
      content={content}
      className={className}
      linkPreviews={linkPreviews}
      noteRefs={noteRefs}
      onNoteLinkClick={handleOpen}
    />
  )
}
