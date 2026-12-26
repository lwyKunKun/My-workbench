import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'

import {
  createVaultItem,
  updateVaultItem,
  type VaultEntryType,
  type VaultItemWithAccounts,
} from '@/admin/pw-api/vault'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Input } from '@/admin/components/ui/input'
import { getMasterKey } from '../vault-session'
import { decryptEntry, encryptEntry } from '../vault-crypto'

/** 条目草稿(明文形态,保存时统一加密) */
interface EntryDraft {
  id?: number
  entryType: VaultEntryType
  roleLabel: string
  username: string
  secret: string
  note: string
}

interface VaultItemDialogProps {
  /** null = 新增分组;非 null = 编辑分组(含快捷添加条目) */
  item: VaultItemWithAccounts | null
  /** 快捷添加条目模式:在末尾追加一个空条目并聚焦 */
  focusNewEntry?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

function emptyDraft(entryType: VaultEntryType = 'PASSWORD'): EntryDraft {
  return { entryType, roleLabel: '', username: '', secret: '', note: '' }
}

/** 解密存量明细为草稿;单条损坏不阻塞其余条目 */
function draftsFromItem(item: VaultItemWithAccounts): EntryDraft[] {
  const key = getMasterKey()
  return (item.accounts ?? []).map((account) => {
    try {
      const plain = decryptEntry(key, account)
      return {
        id: account.id,
        entryType: account.entryType,
        roleLabel: account.roleLabel ?? '',
        username: plain.username,
        secret: plain.secret,
        note: plain.note,
      }
    } catch {
      toast.error(`存在无法解密的条目(${account.roleLabel || '未知'}),保存将删除它`)
      return {
        id: account.id,
        entryType: account.entryType,
        roleLabel: account.roleLabel ?? '',
        username: '',
        secret: '',
        note: '',
      }
    }
  })
}

/**
 * 新增/编辑凭证弹窗:上半为分组信息,下半为动态多条目列表。
 * 保存时逐条生成独立 nonce 前端加密后批量提交。
 */
export function VaultItemDialog({
  item,
  focusNewEntry = false,
  open,
  onOpenChange,
  onSaved,
}: VaultItemDialogProps) {
  // 由父组件以 key 重挂载来重置,状态直接从 props 初始化
  const [title, setTitle] = useState(item?.title ?? '')
  const [url, setUrl] = useState(item?.url ?? '')
  const [tags, setTags] = useState(item?.tags ?? '')
  const [entries, setEntries] = useState<EntryDraft[]>(() => {
    const existing = item ? draftsFromItem(item) : []
    return focusNewEntry ? [...existing, emptyDraft()] : existing.length > 0 ? existing : [emptyDraft()]
  })

  const mutation = useMutation({
    mutationFn: (payload: VaultItemWithAccounts) =>
      payload.id ? updateVaultItem(payload) : createVaultItem(payload),
    onSuccess: () => {
      toast.success('已保存')
      onOpenChange(false)
      onSaved()
    },
  })

  const updateEntry = (index: number, patch: Partial<EntryDraft>) => {
    setEntries((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, ...patch } : entry))
    )
  }

  const addEntry = () => {
    setEntries((prev) => {
      const last = prev[prev.length - 1]
      return [...prev, emptyDraft(last?.entryType ?? 'PASSWORD')]
    })
  }

  const removeEntry = (index: number) => {
    setEntries((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSave = () => {
    if (!title.trim()) {
      toast.error('请填写站点/服务名称')
      return
    }
    if (entries.some((entry) => !entry.secret)) {
      toast.error('存在未填写密码/密钥的条目')
      return
    }
    const payload: VaultItemWithAccounts = {
      id: item?.id,
      title: title.trim(),
      url: url.trim(),
      tags: tags.trim(),
      sortOrder: item?.sortOrder ?? 0,
      accounts: entries.map((entry, index) => ({
        id: entry.id,
        entryType: entry.entryType,
        roleLabel: entry.roleLabel.trim(),
        sortOrder: index,
        // 密钥原文不做 trim(SSH 私钥等对首尾空白敏感)
        ...encryptEntry(getMasterKey(), {
          username: entry.username.trim(),
          secret: entry.secret,
          note: entry.note.trim(),
        }),
      })),
    }
    mutation.mutate(payload)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[680px]'>
        <DialogHeader>
          <DialogTitle>{item?.id ? '编辑凭证' : '新增凭证'}</DialogTitle>
        </DialogHeader>

        <div className='space-y-3'>
          {/* 分组信息 */}
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder='名称(如:生产环境 Nacos / OpenAI API)'
            className='h-9 rounded-lg text-sm'
            autoFocus={!focusNewEntry}
          />
          <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
            <Input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder='链接(可选)'
              className='h-9 rounded-lg text-sm'
            />
            <Input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder='标签(逗号分隔,可选)'
              className='h-9 rounded-lg text-sm'
            />
          </div>

          {/* 动态条目列表 */}
          <div className='max-h-[42vh] space-y-2.5 overflow-y-auto pr-1'>
            {entries.map((entry, index) => {
              const isKey = entry.entryType === 'SECRET_KEY'
              return (
                <div
                  key={entry.id ?? `draft-${index}`}
                  className='space-y-2 rounded-lg border border-border p-3'
                >
                  <div className='flex items-center justify-between'>
                    <div className='flex items-center rounded-md border border-border p-0.5'>
                      {(['PASSWORD', 'SECRET_KEY'] as VaultEntryType[]).map((type) => (
                        <button
                          key={type}
                          type='button'
                          onClick={() => updateEntry(index, { entryType: type })}
                          className={cn(
                            'rounded px-2 py-0.5 text-xs transition-colors',
                            entry.entryType === type
                              ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {type === 'PASSWORD' ? '账号 + 密码' : '单 KEY 密钥'}
                        </button>
                      ))}
                    </div>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon'
                      aria-label='删除条目'
                      title='删除条目'
                      onClick={() => removeEntry(index)}
                      className='size-7 rounded-md text-muted-foreground shadow-none hover:bg-accent hover:text-destructive'
                    >
                      <Trash2 className='size-3.5' strokeWidth={1.75} />
                    </Button>
                  </div>

                  {isKey ? (
                    <>
                      <Input
                        value={entry.roleLabel}
                        onChange={(event) =>
                          updateEntry(index, { roleLabel: event.target.value })
                        }
                        placeholder='用途标签(如:Prod Key / 只读 Token)'
                        className='h-9 rounded-lg text-sm'
                        autoFocus={focusNewEntry && index === entries.length - 1}
                      />
                      <textarea
                        value={entry.secret}
                        onChange={(event) =>
                          updateEntry(index, { secret: event.target.value })
                        }
                        placeholder='密钥值(API Key / Token / SSH 私钥,支持多行)'
                        rows={4}
                        className='w-full resize-y rounded-lg border border-border bg-transparent px-3 py-2 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus:border-zinc-400 dark:bg-[#16161A] dark:focus:border-[#3A3A42]'
                      />
                    </>
                  ) : (
                    <>
                      <Input
                        value={entry.roleLabel}
                        onChange={(event) =>
                          updateEntry(index, { roleLabel: event.target.value })
                        }
                        placeholder='角色/用途(如:超级管理员 / 只读测试号)'
                        className='h-9 rounded-lg text-sm'
                        autoFocus={focusNewEntry && index === entries.length - 1}
                      />
                      <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                        <Input
                          value={entry.username}
                          onChange={(event) =>
                            updateEntry(index, { username: event.target.value })
                          }
                          placeholder='账号/用户名'
                          autoComplete='off'
                          className='h-9 rounded-lg text-sm'
                        />
                        <Input
                          type='password'
                          value={entry.secret}
                          onChange={(event) =>
                            updateEntry(index, { secret: event.target.value })
                          }
                          placeholder='密码'
                          autoComplete='new-password'
                          className='h-9 rounded-lg text-sm'
                        />
                      </div>
                    </>
                  )}

                  <Input
                    value={entry.note}
                    onChange={(event) => updateEntry(index, { note: event.target.value })}
                    placeholder='备注(可选,加密存储)'
                    className='h-8 rounded-lg text-xs'
                  />
                </div>
              )
            })}
          </div>

          <button
            type='button'
            onClick={addEntry}
            className='w-full rounded-lg border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:border-zinc-400 hover:text-foreground dark:hover:border-[#4A4A55]'
          >
            + 添加条目
          </button>
        </div>

        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            className='h-8 rounded-lg px-3 text-xs'
          >
            取消
          </Button>
          <Button
            type='button'
            disabled={!title.trim() || mutation.isPending}
            onClick={handleSave}
            className='h-8 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {mutation.isPending ? '保存中…' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
