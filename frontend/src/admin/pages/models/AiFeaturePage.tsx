import { useCallback, useEffect, useState } from 'react'
import { PageShell } from '@/admin/components/layout/page-shell'
import {
  aiModelOptions,
  bindAiFeature,
  listAiFeature,
  updateAiFeatureThinking,
  type AiFeatureVo,
} from '../../api/ai'

const TYPE_LABEL: Record<string, string> = { chat: '对话', image: '绘画', rerank: '重排' }

/** 功能模型：每个 AI 功能的默认模型绑定（对齐 personal-work models/features） */
export default function AiFeaturePage() {
  const [rows, setRows] = useState<AiFeatureVo[]>([])
  const [options, setOptions] = useState<Record<string, { id: number; displayName: string }[]>>({})
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    setErr('')
    try {
      setRows(await listAiFeature())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // 按类型缓存模型下拉
  async function ensureOptions(type: string) {
    if (options[type]) return
    try {
      const list = await aiModelOptions(type)
      setOptions((prev) => ({ ...prev, [type]: list }))
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onBind(row: AiFeatureVo, modelId: number) {
    setErr('')
    try {
      await bindAiFeature(row.code, modelId)
      setMsg(`「${row.label}」已绑定新默认模型`)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onThinking(row: AiFeatureVo, disable: boolean) {
    setErr('')
    try {
      await updateAiFeatureThinking(row.code, disable)
      setMsg(`「${row.label}」思考模式已更新`)
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  return (
    <PageShell title="功能模型" description="每个 AI 功能的默认模型；切换后下一次调用立即生效">
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-left">功能</th>
                <th className="p-2 text-left">说明</th>
                <th className="p-2 text-left">类型</th>
                <th className="p-2 text-left">默认模型</th>
                <th className="p-2 text-left">思考开关</th>
                <th className="p-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.code} className="border-t border-border">
                  <td className="p-2">
                    <span className="font-medium">{f.label}</span>
                    <span className="ms-1 font-mono text-xs text-muted-foreground">{f.code}</span>
                  </td>
                  <td className="max-w-[260px] truncate p-2 text-xs text-muted-foreground">
                    {f.description}
                  </td>
                  <td className="p-2 text-xs">{TYPE_LABEL[f.modelType] ?? f.modelType}</td>
                  <td className="p-2">
                    {f.bound ? (
                      <span className="text-xs">{f.modelName}</span>
                    ) : (
                      <span className="text-xs text-amber-700 dark:text-amber-400">未绑定</span>
                    )}
                  </td>
                  <td className="p-2">
                    {f.modelType === 'chat' && f.bound ? (
                      <button
                        type="button"
                        className={
                          f.disableThinking === '1'
                            ? 'rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-400'
                            : 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                        }
                        onClick={() => onThinking(f, f.disableThinking !== '1')}
                      >
                        {f.disableThinking === '1' ? '已禁用思考' : '正常思考'}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-2">
                    <select
                      className="h-8 max-w-[200px] rounded-lg border border-input bg-muted px-2 text-xs"
                      value=""
                      onFocus={() => ensureOptions(f.modelType)}
                      onChange={(e) => {
                        if (e.target.value) void onBind(f, Number(e.target.value))
                      }}
                    >
                      <option value="">改绑模型…</option>
                      {(options[f.modelType] ?? []).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.displayName}（{o.id}）
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    加载中…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-muted-foreground">
          绑定立即生效、无需重启；对话功能可额外禁用思考（请求体通过 OpenAI 兼容 extraBody 发送顶层
          thinking.type=disabled）。
        </p>
      </div>
    </PageShell>
  )
}
