import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import {
  deleteImageTask,
  generateImage,
  imageOptions,
  listImageTask,
  type ImageModelOption,
  type ImageTask,
} from '../../api/imagegen'

const PAGE_SIZE = 12

function parseSpec(spec?: string): { defaultSize?: string; sizes?: string[] } {
  try {
    const s = JSON.parse(spec ?? '{}')
    return {
      defaultSize: s.defaultSize,
      sizes: Array.isArray(s.sizes) ? s.sizes : undefined,
    }
  } catch {
    return {}
  }
}

function fmtTime(v?: string) {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('zh-CN', { hour12: false })
}

const STATUS: Record<string, { text: string; cls: string }> = {
  processing: { text: '生成中', cls: 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400' },
  completed: { text: '完成', cls: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  failed: { text: '失败', cls: 'border-destructive/20 bg-destructive/10 text-destructive' },
  pending: { text: '排队', cls: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' },
}

/** AI 绘画工作台：生成 + 我的任务流（134；画廊见 136） */
export default function ImageWorkbenchPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [models, setModels] = useState<ImageModelOption[]>([])
  const [modelId, setModelId] = useState<number | ''>('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState('')
  const [count, setCount] = useState(1)
  const [rows, setRows] = useState<ImageTask[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    imageOptions()
      .then((list) => {
        setModels(list)
        if (list.length > 0) {
          setModelId(list[0].id)
          setSize(parseSpec(list[0].spec).defaultSize ?? '1024x1024')
        }
      })
      .catch((e) => setErr(String(e instanceof Error ? e.message : e)))
  }, [])

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const d = await listImageTask({ pageNum, pageSize: PAGE_SIZE })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum])

  useEffect(() => {
    load()
  }, [load])

  async function generate() {
    if (!modelId || !prompt.trim()) {
      setErr('请选择模型并输入提示词')
      return
    }
    setBusy(true)
    setErr('')
    setMsg('生成中…（同步等待，一般 5~30 秒）')
    try {
      const tasks = await generateImage({ modelId, prompt: prompt.trim(), size, count })
      const ok = tasks.filter((t) => t.status === 'completed').length
      const fail = tasks.length - ok
      setMsg(`生成完成：成功 ${ok} 张${fail > 0 ? `，失败 ${fail} 张` : ''}`)
      setPageNum(1)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
      setMsg('')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: ImageTask) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除任务',
      description: <>确定删除该任务记录？</>,
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteImageTask([row.id])
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const sizes = parseSpec(models.find((m) => m.id === modelId)?.spec).sizes

  return (
    <PageShell
      title="AI 绘画工作台"
      description="绘画模型来自「模型与供应商」image 类型；密钥未配置时生成会明确报错"
    >
      <div className="space-y-4">
        {/* 生成表单 */}
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="h-9 max-w-[220px] rounded-xl border border-input bg-muted px-3 text-sm"
              value={modelId}
              onChange={(e) => {
                const m = models.find((x) => x.id === Number(e.target.value))
                setModelId(Number(e.target.value))
                if (m) setSize(parseSpec(m.spec).defaultSize ?? '1024x1024')
              }}
            >
              {models.length === 0 && <option value="">暂无绘画模型（模型中心创建）</option>}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
            <select
              className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              disabled={models.length === 0}
            >
              {(sizes ?? ['1024x1024']).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} 张
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="min-h-[80px] w-full rounded-xl border border-input bg-muted p-3 text-sm"
            placeholder="提示词：描述画面内容与风格"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              同步生成；密钥走供应商 credential_key 对应的环境变量
            </span>
            <Button onClick={generate} disabled={busy || models.length === 0}>
              {busy ? '生成中…' : '开始生成'}
            </Button>
          </div>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {/* 任务流 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((t) => {
            const st = STATUS[t.status ?? ''] ?? { text: t.status, cls: '' }
            return (
              <div key={t.id} className="overflow-hidden rounded-xl border border-border bg-card">
                {t.status === 'completed' && t.ossUrl ? (
                  <img src={t.ossUrl} alt={t.prompt} className="aspect-square w-full object-cover" />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center bg-muted p-3 text-center text-xs text-muted-foreground">
                    {t.status === 'failed' ? '生成失败' : '生成中…'}
                  </div>
                )}
                <div className="space-y-1 p-2">
                  <p className="line-clamp-2 text-xs" title={t.prompt}>
                    {t.prompt}
                  </p>
                  <div className="flex items-center gap-1">
                    <span className={`rounded border px-1.5 py-0.5 text-xs ${st.cls}`}>{st.text}</span>
                    <span className="text-xs text-muted-foreground">{t.size}</span>
                    {t.elapsedMs != null && (
                      <span className="text-xs text-muted-foreground">{(t.elapsedMs / 1000).toFixed(1)}s</span>
                    )}
                    {t.ossUrl && (
                      <a
                        href={t.ossUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ms-auto text-xs underline"
                      >
                        原图
                      </a>
                    )}
                    <Button
                      size="xs"
                      variant="ghost"
                      className="ms-auto text-destructive"
                      onClick={() => onDelete(t)}
                    >
                      删
                    </Button>
                  </div>
                  {t.status === 'failed' && t.errorMsg && (
                    <p className="line-clamp-2 text-xs text-destructive" title={t.errorMsg}>
                      {t.errorMsg}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{fmtTime(t.createTime)}</p>
                </div>
              </div>
            )
          })}
          {rows.length === 0 && (
            <div className="col-span-full rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {busy ? '加载中…' : '还没有生成记录'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            共 {total} 条 · 第 {pageNum}/{Math.max(1, pages)} 页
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
      </div>
      {confirmDialog}
    </PageShell>
  )
}
