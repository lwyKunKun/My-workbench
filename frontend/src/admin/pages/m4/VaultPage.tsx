import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import {
  addVaultItem,
  deleteVaultItems,
  getVaultMeta,
  initVaultMeta,
  listVaultItems,
  updateVaultItem,
  type VaultAccountCipher,
  type VaultItemPayload,
  type VaultMeta,
} from '../../api/vault'
import {
  decryptEntry,
  deriveMasterKey,
  encryptEntry,
  encryptVerifyText,
  generateSalt,
  verifyMasterKey,
  type VaultEntryPlain,
} from '../../features/vault-crypto'

type UnlockedState = { key: Uint8Array; items: VaultItemPayload[] }

const input = 'h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm'

/** 密码箱（零知识）：主密码只在前端派生密钥，服务端仅存密文；刷新后需重新解锁 */
export default function VaultPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [phase, setPhase] = useState<'loading' | 'init' | 'locked' | 'unlocked'>('loading')
  const [meta, setMeta] = useState<VaultMeta | null>(null)
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [state, setState] = useState<UnlockedState | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<(VaultItemPayload & { plain?: VaultEntryPlain[] }) | null>(null)
  const [revealed, setRevealed] = useState<Record<number, string>>({})

  const loadMeta = useCallback(async () => {
    setErr('')
    try {
      const m = await getVaultMeta()
      if (m && m.kdfSalt) {
        setMeta(m)
        setPhase('locked')
      } else {
        setPhase('init')
      }
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }, [])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  /** 首次初始化：生成盐 → 派生密钥 → 加密校验文本上送 → 解锁进列表 */
  async function doInit() {
    if (!password || password.length < 8) {
      setErr('主密码至少 8 位（无法找回，请牢记）')
      return
    }
    if (password !== password2) {
      setErr('两次输入不一致')
      return
    }
    setUnlocking(true)
    setErr('')
    try {
      const salt = generateSalt()
      const key = await deriveMasterKey(password, salt)
      const verify = encryptVerifyText(key)
      await initVaultMeta({ kdfSalt: salt, ...verify })
      setMeta({ kdfSalt: salt, ...verify })
      setState({ key, items: [] })
      setPhase('unlocked')
      setPassword('')
      setPassword2('')
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setUnlocking(false)
    }
  }

  /** 解锁：派生密钥 → 解密校验文本比对 */
  async function doUnlock() {
    if (!meta || !password) return
    setUnlocking(true)
    setErr('')
    try {
      const key = await deriveMasterKey(password, meta.kdfSalt)
      if (!verifyMasterKey(key, meta)) {
        setErr('主密码错误')
        return
      }
      const items = await listVaultItems()
      setState({ key, items: items ?? [] })
      setPhase('unlocked')
      setPassword('')
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setUnlocking(false)
    }
  }

  /** 保存分组（明细前端加密后提交） */
  async function saveItem() {
    if (!edit || !state) return
    if (!edit.title?.trim()) {
      setErr('标题必填')
      return
    }
    setBusy(true)
    setErr('')
    try {
      const accounts: VaultAccountCipher[] = (edit.plain ?? []).map((p, i) => ({
        ...(edit.accounts?.[i]?.id ? { id: edit.accounts![i].id } : {}),
        entryType: edit.accounts?.[i]?.entryType ?? 'PASSWORD',
        roleLabel: edit.accounts?.[i]?.roleLabel ?? '',
        sortOrder: i,
        ...encryptEntry(state.key, p),
      }))
      const payload: VaultItemPayload = {
        id: edit.id,
        title: edit.title,
        url: edit.url,
        tags: edit.tags,
        sortOrder: edit.sortOrder ?? 0,
        remark: edit.remark,
        accounts,
      }
      if (edit.id) await updateVaultItem(payload)
      else await addVaultItem(payload)
      setEdit(null)
      setMsg('已保存（密文上送）')
      const items = await listVaultItems()
      setState({ key: state.key, items: items ?? [] })
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  /** 打开编辑：解密已有明细为明文 */
  function openEdit(item?: VaultItemPayload) {
    if (!state) return
    if (item) {
      const plain = (item.accounts ?? []).map((a) => {
        try {
          return decryptEntry(state.key, a)
        } catch {
          return { username: '(解密失败)', secret: '', note: '' }
        }
      })
      setEdit({ ...item, plain })
    } else {
      setEdit({
        title: '',
        url: '',
        tags: '',
        sortOrder: 0,
        accounts: [{ entryType: 'PASSWORD', roleLabel: '' } as VaultAccountCipher],
        plain: [{ username: '', secret: '', note: '' }],
      })
    }
  }

  /** 复制密码：临时解密写入剪贴板 */
  async function copySecret(item: VaultItemPayload, idx: number) {
    if (!state) return
    const a = item.accounts?.[idx]
    if (!a) return
    try {
      const plain = decryptEntry(state.key, a)
      await navigator.clipboard.writeText(plain.secret)
      setRevealed((prev) => ({ ...prev, [idx]: plain.secret }))
      setMsg('已复制到剪贴板')
      setTimeout(() => setRevealed((prev) => {
        const next = { ...prev }
        delete next[idx]
        return next
      }), 2000)
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDelete(item: VaultItemPayload) {
    if (!item.id) return
    const ok = await confirm({
      title: '删除凭证',
      description: (
        <>
          确定删除「<span className="font-medium text-foreground">{item.title}</span>
          」及其全部明细？
        </>
      ),
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteVaultItems([item.id])
      setState((s) => (s ? { key: s.key, items: s.items.filter((i) => i.id !== item.id) } : s))
      setMsg('已删除')
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  // ---------- 三态渲染 ----------

  return (
    <PageShell
      title="密码箱"
      description="零知识设计：主密码不离开浏览器，服务端只存密文；刷新页面需重新解锁"
    >
      <div className="space-y-4">
        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        {phase === 'loading' && <p className="text-sm text-muted-foreground">加载中…</p>}

        {phase === 'init' && (
          <div className="mx-auto max-w-sm space-y-3 rounded-2xl border border-border bg-card p-5">
            <h3 className="text-base font-semibold">初始化密码箱</h3>
            <p className="text-xs text-muted-foreground">
              设置主密码。密钥由主密码在本地派生，<b>服务端无法找回</b>，遗忘后数据不可恢复。
            </p>
            <Input
              type="password"
              placeholder="主密码（至少 8 位）"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              type="password"
              placeholder="确认主密码"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
            />
            <Button className="w-full" onClick={doInit} disabled={unlocking}>
              {unlocking ? '派生密钥中…' : '初始化'}
            </Button>
          </div>
        )}

        {phase === 'locked' && (
          <div className="mx-auto max-w-sm space-y-3 rounded-2xl border border-border bg-card p-5">
            <h3 className="text-base font-semibold">解锁密码箱</h3>
            <Input
              type="password"
              placeholder="主密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void doUnlock()
              }}
            />
            <Button className="w-full" onClick={doUnlock} disabled={unlocking}>
              {unlocking ? '解锁中…' : '解锁'}
            </Button>
          </div>
        )}

        {phase === 'unlocked' && state && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                已解锁 · {state.items.length} 个凭证分组
              </span>
              <Button size="sm" onClick={() => openEdit()}>
                ＋ 新增凭证
              </Button>
            </div>

            {state.items.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">
                暂无凭证，点右上角新增
              </p>
            )}

            <div className="space-y-3">
              {state.items.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-card">
                  <div className="flex items-center gap-2 border-b border-border p-3">
                    <span className="text-sm font-semibold">{item.title}</span>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="truncate font-mono text-xs text-muted-foreground hover:underline"
                      >
                        {item.url}
                      </a>
                    )}
                    {item.tags && (
                      <span className="text-xs text-muted-foreground">#{item.tags.split(',').join(' #')}</span>
                    )}
                    <div className="ms-auto flex gap-1">
                      <Button size="xs" variant="outline" onClick={() => openEdit(item)}>
                        编辑
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => onDelete(item)}
                      >
                        删
                      </Button>
                    </div>
                  </div>
                  <table className="w-full text-sm">
                    <tbody>
                      {(item.accounts ?? []).map((a, idx) => (
                        <tr key={a.id ?? idx} className="border-t border-border">
                          <td className="p-2 text-xs text-muted-foreground">
                            {a.entryType === 'SECRET_KEY' ? '密钥' : '账号密码'}
                            {a.roleLabel ? ` · ${a.roleLabel}` : ''}
                          </td>
                          <td className="p-2 font-mono text-xs">
                            {revealed[idx] ?? '••••••••'}
                          </td>
                          <td className="p-2 text-end">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => copySecret(item, idx)}
                            >
                              复制
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {(item.accounts ?? []).length === 0 && (
                        <tr>
                          <td className="p-3 text-xs text-muted-foreground" colSpan={3}>
                            无明细
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </>
        )}

        {/* 编辑弹窗 */}
        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="max-h-[92dvh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">{edit.id ? '编辑凭证' : '新增凭证'}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    站点/名称 <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={edit.title ?? ''}
                    onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">链接</label>
                  <Input
                    value={edit.url ?? ''}
                    onChange={(e) => setEdit({ ...edit, url: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">标签（逗号分隔，明文可搜索）</label>
                <Input
                  value={edit.tags ?? ''}
                  onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">
                    明细（敏感字段前端加密后上送）
                  </label>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setEdit({
                        ...edit,
                        accounts: [
                          ...(edit.accounts ?? []),
                          { entryType: 'PASSWORD', roleLabel: '' } as VaultAccountCipher,
                        ],
                        plain: [
                          ...(edit.plain ?? []),
                          { username: '', secret: '', note: '' },
                        ],
                      })
                    }}
                  >
                    ＋ 加明细
                  </Button>
                </div>
                {(edit.plain ?? []).map((p, i) => {
                  const acc = edit.accounts?.[i]
                  return (
                    <div key={i} className="space-y-2 rounded-xl border border-border p-3">
                      <div className="flex items-center gap-2">
                        <select
                          className={input + ' max-w-[140px]'}
                          value={acc?.entryType ?? 'PASSWORD'}
                          onChange={(e) => {
                            const accounts = [...(edit.accounts ?? [])]
                            accounts[i] = { ...acc, entryType: e.target.value } as VaultAccountCipher
                            setEdit({ ...edit, accounts })
                          }}
                        >
                          <option value="PASSWORD">账号密码</option>
                          <option value="SECRET_KEY">单密钥</option>
                        </select>
                        <Input
                          placeholder="角色/用途（明文，如 生产主 Key）"
                          value={acc?.roleLabel ?? ''}
                          onChange={(e) => {
                            const accounts = [...(edit.accounts ?? [])]
                            accounts[i] = { ...acc, roleLabel: e.target.value } as VaultAccountCipher
                            setEdit({ ...edit, accounts })
                          }}
                        />
                        <Button
                          size="xs"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => {
                            const accounts = (edit.accounts ?? []).filter((_, x) => x !== i)
                            const plain = (edit.plain ?? []).filter((_, x) => x !== i)
                            setEdit({ ...edit, accounts, plain })
                          }}
                        >
                          删
                        </Button>
                      </div>
                      {acc?.entryType !== 'SECRET_KEY' && (
                        <Input
                          placeholder="账号"
                          value={p.username}
                          onChange={(e) => {
                            const plain = [...(edit.plain ?? [])]
                            plain[i] = { ...p, username: e.target.value }
                            setEdit({ ...edit, plain })
                          }}
                        />
                      )}
                      <Input
                        type="password"
                        placeholder={acc?.entryType === 'SECRET_KEY' ? '密钥' : '密码'}
                        value={p.secret}
                        onChange={(e) => {
                          const plain = [...(edit.plain ?? [])]
                          plain[i] = { ...p, secret: e.target.value }
                          setEdit({ ...edit, plain })
                        }}
                      />
                      <Input
                        placeholder="备注（加密）"
                        value={p.note}
                        onChange={(e) => {
                          const plain = [...(edit.plain ?? [])]
                          plain[i] = { ...p, note: e.target.value }
                          setEdit({ ...edit, plain })
                        }}
                      />
                    </div>
                  )
                })}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEdit(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={saveItem}>
                  保存（加密上送）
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
