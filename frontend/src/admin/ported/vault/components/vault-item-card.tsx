import { useState } from 'react'
import {
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'

import type { VaultAccountCipher, VaultItemWithAccounts } from '@/admin/pw-api/vault'
import { cn } from '@/admin/pw-lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/admin/components/ui/dropdown-menu'
import { Button } from '@/admin/components/ui/button'
import { copyVaultSecret } from '../vault-clipboard'
import { maskCredential, splitTags } from '../lib'

/** 明细行:密文 + 已解密明文(页面解锁后解密,锁定随组件卸载销毁) */
export interface VaultAccountRow extends VaultAccountCipher {
  username: string
  secret: string
  note: string
  /** 解密失败(数据损坏或密钥不匹配) */
  broken?: boolean
}

interface VaultItemCardProps {
  item: VaultItemWithAccounts
  accounts: VaultAccountRow[]
  onEdit: () => void
  onAddEntry: () => void
  onDelete: () => void
}

/** 凭证卡片:头部(名称/外链/标签/操作菜单) + 多条目紧凑列表 */
export function VaultItemCard({
  item,
  accounts,
  onEdit,
  onAddEntry,
  onDelete,
}: VaultItemCardProps) {
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set())
  const tags = splitTags(item.tags)

  const toggleReveal = (account: VaultAccountRow) => {
    if (account.id == null || account.broken) return
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(account.id as number)) {
        next.delete(account.id as number)
      } else {
        next.add(account.id as number)
      }
      return next
    })
  }

  const copySecret = (account: VaultAccountRow) => {
    if (account.broken) return
    void copyVaultSecret(
      account.secret,
      account.entryType === 'SECRET_KEY' ? '密钥' : '密码'
    )
  }

  const copyUsername = (account: VaultAccountRow) => {
    if (account.username) {
      void copyVaultSecret(account.username, '账号')
    }
  }

  return (
    <article className='rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300 dark:shadow-none dark:hover:border-[#3A3A42]'>
      {/* 卡片头部 */}
      <div className='flex items-start justify-between gap-2 px-4 pt-3.5'>
        <div className='min-w-0 flex-1'>
          <div className='flex min-w-0 items-center gap-1.5'>
            <h3 className='truncate text-sm font-semibold'>{item.title}</h3>
            {item.url ? (
              <a
                href={item.url}
                target='_blank'
                rel='noreferrer'
                aria-label={`打开 ${item.title} 链接`}
                title={item.url}
                className='shrink-0 text-muted-foreground transition-colors hover:text-foreground'
              >
                <ExternalLink className='size-3.5' strokeWidth={1.75} />
              </a>
            ) : null}
          </div>
          {tags.length > 0 && (
            <div className='mt-1.5 flex flex-wrap gap-1'>
              {tags.map((tag) => (
                <span
                  key={tag}
                  className='rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground'
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon'
              aria-label='更多操作'
              className='size-7 shrink-0 rounded-md text-muted-foreground shadow-none hover:bg-accent'
            >
              <MoreHorizontal className='size-4' />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-40'>
            <DropdownMenuItem onClick={onAddEntry}>
              <Plus />
              快捷添加条目
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              编辑
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className='text-destructive focus:text-destructive'
              onClick={onDelete}
            >
              <Trash2 />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 多条目紧凑列表 */}
      <div className='mt-2 divide-y divide-border border-t border-border px-4 pb-1'>
        {accounts.length === 0 && (
          <p className='py-4 text-center text-xs text-muted-foreground'>
            暂无条目,右上角菜单可快捷添加
          </p>
        )}
        {accounts.map((account) => {
          const isKey = account.entryType === 'SECRET_KEY'
          const revealed =
            account.id != null && revealedIds.has(account.id) && !account.broken
          return (
            <div
              key={account.id ?? account.nonce}
              className='flex items-center gap-2 py-2'
            >
              {isKey ? (
                <span className='shrink-0 rounded border border-amber-500/20 bg-amber-500/10 px-1 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-400'>
                  KEY
                </span>
              ) : (
                <span
                  className={cn(
                    'max-w-28 shrink-0 truncate rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] text-muted-foreground',
                    !account.roleLabel && 'border-dashed'
                  )}
                  title={account.roleLabel}
                >
                  {account.roleLabel || '账号'}
                </span>
              )}

              {/* 值:PASSWORD 显示脱敏账号,SECRET_KEY 显示脱敏密钥 */}
              <span className='min-w-0 flex-1 truncate font-mono text-xs text-foreground/80'>
                {account.broken ? (
                  <span className='font-sans text-destructive'>解密失败</span>
                ) : isKey ? (
                  revealed ? (
                    <span className='whitespace-pre break-all'>{account.secret}</span>
                  ) : (
                    maskCredential(account.secret) || '••••••••'
                  )
                ) : (
                  maskCredential(account.username) || <span className='font-sans text-muted-foreground'>未填账号</span>
                )}
              </span>

              {/* 快捷操作 */}
              <div className='flex shrink-0 items-center gap-0.5'>
                {!isKey && (
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    aria-label='复制账号'
                    title='复制账号'
                    disabled={!account.username}
                    onClick={() => copyUsername(account)}
                    className='size-7 rounded-md text-muted-foreground shadow-none hover:bg-accent hover:text-foreground'
                  >
                    <Copy className='size-3.5' strokeWidth={1.75} />
                  </Button>
                )}
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  aria-label={revealed ? '隐藏明文' : '显示明文'}
                  title={revealed ? '隐藏明文' : '显示明文'}
                  disabled={account.broken}
                  onClick={() => toggleReveal(account)}
                  className='size-7 rounded-md text-muted-foreground shadow-none hover:bg-accent hover:text-foreground'
                >
                  {revealed ? (
                    <EyeOff className='size-3.5' strokeWidth={1.75} />
                  ) : (
                    <Eye className='size-3.5' strokeWidth={1.75} />
                  )}
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  aria-label={isKey ? '复制密钥' : '复制密码'}
                  title={isKey ? '复制密钥' : '复制密码'}
                  disabled={account.broken || !account.secret}
                  onClick={() => copySecret(account)}
                  className='size-7 rounded-md text-muted-foreground shadow-none hover:bg-accent hover:text-foreground'
                >
                  <KeyRound className='size-3.5' strokeWidth={1.75} />
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </article>
  )
}
