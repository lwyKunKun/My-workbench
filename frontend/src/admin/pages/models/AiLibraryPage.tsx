import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addAiModel,
  addAiProvider,
  changeAiModelStatus,
  deleteAiModel,
  deleteAiProvider,
  listAiModel,
  listAiProvider,
  updateAiModel,
  updateAiProvider,
  type AiModel,
  type AiProvider,
} from '../../api/ai'

const PAGE_SIZE = 10

const TYPE_LABEL: Record<string, string> = { chat: '对话', image: '绘画', rerank: '重排' }

/** 模型与供应商：模型库分页管理 + 供应商维护（对齐 personal-work models/library） */
export default function AiLibraryPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [tab, setTab] = useState<'model' | 'provider'>('model')

  // 模型库
  const [rows, setRows] = useState<AiModel[]>([])
  const [total, setTotal] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [modelType, setModelType] = useState('')
  const [providerCode, setProviderCode] = useState('')
  const [providers, setProviders] = useState<AiProvider[]>([])
  const [modelEdit, setModelEdit] = useState<AiModel | null>(null)
  const [providerEdit, setProviderEdit] = useState<AiProvider | null>(null)

  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const loadModels = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const d = await listAiModel({
        modelType: modelType || undefined,
        providerCode: providerCode || undefined,
        pageNum,
        pageSize: PAGE_SIZE,
      })
      setRows(d.rows)
      setTotal(d.total)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [pageNum, modelType, providerCode])

  const loadProviders = useCallback(async () => {
    try {
      setProviders(await listAiProvider())
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [])

  useEffect(() => {
    loadModels()
  }, [loadModels])

  useEffect(() => {
    loadProviders()
  }, [loadProviders])

  async function saveModel() {
    if (!modelEdit) return
    setBusy(true)
    setErr('')
    try {
      if (modelEdit.id) await updateAiModel(modelEdit)
      else await addAiModel(modelEdit)
      setModelEdit(null)
      setMsg('已保存')
      await loadModels()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function saveProvider() {
    if (!providerEdit) return
    setBusy(true)
    setErr('')
    try {
      if (providerEdit.id) await updateAiProvider(providerEdit)
      else await addAiProvider(providerEdit)
      setProviderEdit(null)
      setMsg('已保存')
      await loadProviders()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDeleteModel(row: AiModel) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除模型',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.displayName}</span>
          」？被功能绑定时需先解绑。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteAiModel(row.id)
      setMsg('已删除')
      loadModels()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onToggleModel(row: AiModel) {
    if (!row.id) return
    try {
      await changeAiModelStatus(row.id, row.status === '0' ? '1' : '0')
      loadModels()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDeleteProvider(row: AiProvider) {
    if (!row.id) return
    const ok = await confirm({
      title: '删除供应商',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{row.displayName}</span>
          」？名下有模型时需先删除模型。
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteAiProvider(row.id)
      setMsg('已删除')
      loadProviders()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageShell
      title="模型与供应商"
      description="供应商只存协议与密钥引用路径，真实密钥走环境变量"
      actions={
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'model' ? 'default' : 'outline'}
            onClick={() => setTab('model')}
          >
            模型库
          </Button>
          <Button
            size="sm"
            variant={tab === 'provider' ? 'default' : 'outline'}
            onClick={() => setTab('provider')}
          >
            供应商
          </Button>
          {tab === 'model' ? (
            <Button
              size="sm"
              onClick={() =>
                setModelEdit({
                  modelType: 'chat',
                  providerCode: providers[0]?.code ?? '',
                  modelKey: '',
                  displayName: '',
                  spec: '{}',
                  status: '0',
                  sortOrder: 0,
                })
              }
            >
              ＋ 新增模型
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() =>
                setProviderEdit({
                  code: '',
                  displayName: '',
                  protocol: 'openai-chat',
                  baseUrl: '',
                  credentialKey: '',
                  status: '0',
                  sortOrder: 0,
                })
              }
            >
              ＋ 新增供应商
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {tab === 'model' ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                value={modelType}
                onChange={(e) => {
                  setModelType(e.target.value)
                  setPageNum(1)
                }}
              >
                <option value="">全部类型</option>
                {Object.entries(TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                className="h-9 rounded-xl border border-input bg-muted px-3 text-sm"
                value={providerCode}
                onChange={(e) => {
                  setProviderCode(e.target.value)
                  setPageNum(1)
                }}
              >
                <option value="">全部供应商</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">ID</th>
                    <th className="p-2 text-left">显示名</th>
                    <th className="p-2 text-left">类型</th>
                    <th className="p-2 text-left">供应商</th>
                    <th className="p-2 text-left">模型 ID</th>
                    <th className="p-2 text-left">排序</th>
                    <th className="p-2 text-left">状态</th>
                    <th className="p-2 text-left">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.id} className="border-t border-border">
                      <td className="p-2">{m.id}</td>
                      <td className="p-2 font-medium">{m.displayName}</td>
                      <td className="p-2 text-xs">{TYPE_LABEL[m.modelType] ?? m.modelType}</td>
                      <td className="p-2 font-mono text-xs">{m.providerCode}</td>
                      <td className="p-2 font-mono text-xs">{m.modelKey}</td>
                      <td className="p-2 tabular-nums">{m.sortOrder ?? 0}</td>
                      <td className="p-2">
                        <button
                          type="button"
                          className={
                            m.status === '0'
                              ? 'rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'
                              : 'rounded border border-zinc-500/20 bg-zinc-500/10 px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400'
                          }
                          onClick={() => onToggleModel(m)}
                        >
                          {m.status === '0' ? '启用' : '停用'}
                        </button>
                      </td>
                      <td className="space-x-1 whitespace-nowrap p-2">
                        <Button size="xs" variant="outline" onClick={() => setModelEdit({ ...m })}>
                          编辑
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => onDeleteModel(m)}
                        >
                          删
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-muted-foreground">
                        {busy ? '加载中…' : '暂无模型'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>
                共 {total} 条 · 第 {pageNum}/{pages} 页
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => p - 1)}
              >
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
          </>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="p-2 text-left">标识</th>
                  <th className="p-2 text-left">显示名</th>
                  <th className="p-2 text-left">协议</th>
                  <th className="p-2 text-left">Base URL</th>
                  <th className="p-2 text-left">密钥引用</th>
                  <th className="p-2 text-left">状态</th>
                  <th className="p-2 text-left">操作</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="p-2 font-mono text-xs">{p.code}</td>
                    <td className="p-2 font-medium">{p.displayName}</td>
                    <td className="p-2 font-mono text-xs">{p.protocol}</td>
                    <td className="max-w-[220px] truncate p-2 font-mono text-xs">
                      {p.baseUrl || '—'}
                    </td>
                    <td className="max-w-[180px] truncate p-2 font-mono text-xs text-muted-foreground">
                      {p.credentialKey || '—'}
                    </td>
                    <td className="p-2 text-xs">{p.status === '0' ? '启用' : '停用'}</td>
                    <td className="space-x-1 whitespace-nowrap p-2">
                      <Button size="xs" variant="outline" onClick={() => setProviderEdit({ ...p })}>
                        编辑
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => onDeleteProvider(p)}
                      >
                        删
                      </Button>
                    </td>
                  </tr>
                ))}
                {providers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      暂无供应商
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 模型弹窗 */}
        {modelEdit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setModelEdit(null)}
          >
            <div
              className="max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{modelEdit.id ? '编辑模型' : '新增模型'}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">模型类型</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={modelEdit.modelType}
                    disabled={!!modelEdit.id}
                    onChange={(e) => setModelEdit({ ...modelEdit, modelType: e.target.value })}
                  >
                    {Object.entries(TYPE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">供应商</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={modelEdit.providerCode}
                    onChange={(e) => setModelEdit({ ...modelEdit, providerCode: e.target.value })}
                  >
                    {providers.map((p) => (
                      <option key={p.id} value={p.code}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    厂商模型 ID <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="如 deepseek-chat"
                    value={modelEdit.modelKey}
                    onChange={(e) => setModelEdit({ ...modelEdit, modelKey: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    显示名 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="如 DeepSeek Chat"
                    value={modelEdit.displayName}
                    onChange={(e) => setModelEdit({ ...modelEdit, displayName: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  spec JSON
                  <span className="ms-1 font-normal text-muted-foreground/80">
                    （对话：temperature/maxTokens）
                  </span>
                </label>
                <textarea
                  className="min-h-[80px] w-full rounded-xl border border-input bg-muted p-3 font-mono text-xs"
                  value={modelEdit.spec || '{}'}
                  onChange={(e) => setModelEdit({ ...modelEdit, spec: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">排序</label>
                  <Input
                    type="number"
                    value={modelEdit.sortOrder ?? 0}
                    onChange={(e) => setModelEdit({ ...modelEdit, sortOrder: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">状态</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={modelEdit.status || '0'}
                    onChange={(e) => setModelEdit({ ...modelEdit, status: e.target.value })}
                  >
                    <option value="0">启用</option>
                    <option value="1">停用</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setModelEdit(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={saveModel}>
                  保存
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* 供应商弹窗 */}
        {providerEdit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setProviderEdit(null)}
          >
            <div
              className="max-h-[92dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">
                {providerEdit.id ? '编辑供应商' : '新增供应商'}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    标识 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder="小写字母/数字/中划线"
                    value={providerEdit.code}
                    disabled={!!providerEdit.id}
                    onChange={(e) => setProviderEdit({ ...providerEdit, code: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    显示名 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={providerEdit.displayName}
                    onChange={(e) => setProviderEdit({ ...providerEdit, displayName: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">协议</label>
                <select
                  className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                  value={providerEdit.protocol}
                  onChange={(e) => setProviderEdit({ ...providerEdit, protocol: e.target.value })}
                >
                  <option value="openai-chat">openai-chat</option>
                  <option value="zhipu">zhipu</option>
                  <option value="volc">volc</option>
                  <option value="minimax">minimax</option>
                  <option value="openrouter">openrouter</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Base URL</label>
                <Input
                  placeholder="如 https://api.deepseek.com"
                  value={providerEdit.baseUrl || ''}
                  onChange={(e) => setProviderEdit({ ...providerEdit, baseUrl: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  密钥引用
                  <span className="ms-1 font-normal text-muted-foreground/80">
                    （如 env:WB_LLM_API_KEY，不存密钥值）
                  </span>
                </label>
                <Input
                  value={providerEdit.credentialKey || ''}
                  onChange={(e) => setProviderEdit({ ...providerEdit, credentialKey: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">排序</label>
                  <Input
                    type="number"
                    value={providerEdit.sortOrder ?? 0}
                    onChange={(e) =>
                      setProviderEdit({ ...providerEdit, sortOrder: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">状态</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={providerEdit.status || '0'}
                    onChange={(e) => setProviderEdit({ ...providerEdit, status: e.target.value })}
                  >
                    <option value="0">启用</option>
                    <option value="1">停用</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setProviderEdit(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={saveProvider}>
                  保存
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  )
}
