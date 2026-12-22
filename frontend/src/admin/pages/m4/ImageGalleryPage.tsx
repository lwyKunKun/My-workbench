import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { listImageTask, type ImageTask } from '../../api/imagegen'

/** 作品画廊：已完成作品的网格浏览（点击看大图） */
export default function ImageGalleryPage() {
  const [rows, setRows] = useState<ImageTask[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [preview, setPreview] = useState<ImageTask | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const d = await listImageTask({ status: 'completed', pageNum, pageSize: 24 })
      setRows(d.rows)
      setTotal(d.total)
    } catch {
      // 静默
    } finally {
      setBusy(false)
    }
  }, [pageNum])

  useEffect(() => {
    load()
  }, [load])

  const pages = Math.max(1, Math.ceil(total / 24))

  return (
    <PageShell title="作品画廊" description={`已完成的作品（共 ${total} 张）`}>
      <div className="space-y-4">
        <div className="columns-2 gap-3 md:columns-3 xl:columns-4 [&>*]:mb-3">
          {rows.map((t) => (
            <div
              key={t.id}
              className="group break-inside-avoid cursor-zoom-in overflow-hidden rounded-xl border border-border bg-card"
              onClick={() => setPreview(t)}
            >
              <img src={t.ossUrl} alt={t.prompt} className="w-full object-cover" />
              <p className="line-clamp-1 p-2 text-xs text-muted-foreground" title={t.prompt}>
                {t.prompt}
              </p>
            </div>
          ))}
          {rows.length === 0 && (
            <div className="col-span-full rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {busy ? '加载中…' : '画廊暂无作品，去工作台生成'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            第 {pageNum}/{pages} 页
          </span>
          <Button size="xs" variant="outline" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>
            上一页
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={pageNum >= pages}
            onClick={() => setPageNum((p) => p + 1)}
          >
            下一页
          </Button>
        </div>

        {preview && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
            onClick={() => setPreview(null)}
          >
            <div className="max-h-[92dvh] max-w-3xl space-y-2 overflow-y-auto">
              <img src={preview.ossUrl} alt={preview.prompt} className="rounded-xl" />
              <p className="text-center text-sm text-white/90">{preview.prompt}</p>
              <p className="text-center text-xs text-white/60">
                {preview.modelKey} · {preview.size} · {preview.providerCode}
              </p>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  )
}
