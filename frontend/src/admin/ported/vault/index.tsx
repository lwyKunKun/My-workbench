import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Lock, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import {
  deleteVaultItems,
  getVaultMeta,
  listVaultItems,
  type VaultItemWithAccounts,
  type VaultMetaStatus,
} from '@/admin/pw-api/vault'
import { ModeSwitch } from '@/admin/components/layout/mode-switch'
import { ThemeSwitch } from '@/admin/components/theme-switch'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { SidebarTrigger } from '@/admin/components/ui/sidebar'
import { VaultInitCard } from './components/vault-init-card'
import { VaultItemCard, type VaultAccountRow } from './components/vault-item-card'
import { VaultItemDialog } from './components/vault-item-dialog'
import { VaultUnlockCard } from './components/vault-unlock-card'
import { getMasterKey, lockVault, setVaultStatus, useVaultSession } from './vault-session'
import { decryptEntry } from './vault-crypto'

/**
 * 密码箱页(零知识):未初始化 → 初始化卡片;已初始化未解锁 → 解锁卡片;
 * 解锁后为双栏凭证卡片网格。主密钥仅存内存,刷新/15 分钟无操作自动锁定。
 */
export function VaultPage() {
  const queryClient = useQueryClient()
  const status = useVaultSession((s) => s.status)
  const [keyword, setKeyword] = useState('')
  const [dialogTarget, setDialogTarget] = useState<VaultItemWithAccounts | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  /** 每次打开递增,作为弹窗 key 强制重挂载以重置表单状态 */
  const [dialogEpoch, setDialogEpoch] = useState(0)
  const [dialogFocusNew, setDialogFocusNew] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<VaultItemWithAccounts | null>(null)

  const metaQuery = useQuery({
    queryKey: ['vaultMeta'],
    queryFn: getVaultMeta,
    staleTime: Infinity,
  })

  // 元信息驱动初始状态;已解锁时不降级(避免元信息重取打断会话)
  useEffect(() => {
    if (metaQuery.isLoading) return
    if (metaQuery.data == null) {
      setVaultStatus('uninitialized')
    } else if (useVaultSession.getState().status !== 'unlocked') {
      setVaultStatus('locked')
    }
  }, [metaQuery.data, metaQuery.isLoading])

  const itemsQuery = useQuery({
    queryKey: ['vaultItems'],
    queryFn: listVaultItems,
    enabled: status === 'unlocked',
  })

  // 列表解密:明文仅存在于本渲染周期,锁定即随组件卸载销毁
  const items = useMemo(() => {
    const raw = itemsQuery.data
    if (!raw) return []
    let key: Uint8Array
    try {
      key = getMasterKey()
    } catch {
      return []
    }
    return raw.map((item) => ({
      item,
      accounts: (item.accounts ?? []).map((account): VaultAccountRow => {
        try {
          const plain = decryptEntry(key, account)
          return { ...account, username: plain.username, secret: plain.secret, note: plain.note }
        } catch {
          return { ...account, username: '', secret: '', note: '', broken: true }
        }
      }),
    }))
  }, [itemsQuery.data])

  // 即时搜索:名称 / 链接 / 标签 / 角色 / 账号(均为明文元数据)
  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return items
    return items.filter(({ item, accounts }) =>
      [
        item.title,
        item.url ?? '',
        item.tags ?? '',
        ...accounts.flatMap((account) => [account.roleLabel ?? '', account.username]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(kw)
    )
  }, [items, keyword])

  const invalidateItems = () => {
    void queryClient.invalidateQueries({ queryKey: ['vaultItems'] })
  }

  const handleInitialized = (meta: VaultMetaStatus) => {
    queryClient.setQueryData(['vaultMeta'], meta)
  }

  const openCreate = () => {
    setDialogTarget(null)
    setDialogFocusNew(false)
    setDialogEpoch((epoch) => epoch + 1)
    setDialogOpen(true)
  }

  const openEdit = (item: VaultItemWithAccounts) => {
    setDialogTarget(item)
    setDialogFocusNew(false)
    setDialogEpoch((epoch) => epoch + 1)
    setDialogOpen(true)
  }

  const openAddEntry = (item: VaultItemWithAccounts) => {
    setDialogTarget(item)
    setDialogFocusNew(true)
    setDialogEpoch((epoch) => epoch + 1)
    setDialogOpen(true)
  }

  const handleLock = () => {
    setDialogTarget(null)
    setDialogOpen(false)
    setDeleteTarget(null)
    lockVault()
  }

  const deleteMutation = useMutation({
    mutationFn: (ids: number[]) => deleteVaultItems(ids),
    onSuccess: () => {
      toast.success('已删除')
      setDeleteTarget(null)
      invalidateItems()
    },
  })

  return (
    <div className='flex h-svh min-h-0 flex-col bg-background text-foreground'>
      {/* 移动端顶栏(桌面端不保证,见 desktop-only 约定) */}
      <div className='flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden'>
        <SidebarTrigger className='text-muted-foreground' />
        <span className='text-sm font-medium'>密码箱</span>
        <ThemeSwitch />
        <ModeSwitch target='console' />
      </div>

      <div className='hidden h-14 shrink-0 items-center justify-between px-4 md:flex'>
        <div className='flex items-center gap-2'>
          <SidebarTrigger
            variant='outline'
            aria-label='展开或收起侧边栏'
            className='size-8 rounded-lg border-border bg-background text-muted-foreground shadow-none hover:bg-accent hover:text-accent-foreground'
          />
          <span className='text-sm font-medium'>密码箱</span>
        </div>
        <div className='flex items-center gap-1'>
          <ThemeSwitch />
          <ModeSwitch target='console' />
        </div>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div className='mx-auto w-full max-w-[1100px] px-4 pt-4 pb-16 sm:px-6'>
          {metaQuery.isLoading ? (
            <div className='flex min-h-[60vh] items-center justify-center text-xs text-muted-foreground'>
              加载中…
            </div>
          ) : status === 'uninitialized' ? (
            <VaultInitCard onInitialized={handleInitialized} />
          ) : status === 'locked' ? (
            metaQuery.data && <VaultUnlockCard meta={metaQuery.data} />
          ) : (
            <>
              {/* 顶部工具栏:即时搜索 + 锁定 + 新增 */}
              <div className='flex flex-wrap items-center gap-2'>
                <div className='relative min-w-0 flex-1'>
                  <Search
                    className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground'
                    strokeWidth={1.75}
                  />
                  <Input
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder='搜索名称 / 链接 / 标签 / 角色 / 账号'
                    className='h-9 rounded-lg pr-3 pl-8 text-sm'
                  />
                </div>
                <div className='flex items-center gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    onClick={handleLock}
                    className='h-9 gap-1.5 rounded-lg px-3 text-xs shadow-none'
                  >
                    <Lock className='size-3.5' strokeWidth={1.75} />
                    立即锁定
                  </Button>
                  <Button
                    type='button'
                    onClick={openCreate}
                    className='h-9 gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                  >
                    <Plus className='size-3.5' strokeWidth={1.75} />
                    新增凭证
                  </Button>
                </div>
              </div>

              {/* 双栏凭证卡片网格 */}
              {itemsQuery.isLoading ? (
                <div className='mt-16 text-center text-xs text-muted-foreground'>
                  凭证加载中…
                </div>
              ) : items.length === 0 ? (
                <div className='col-span-full flex min-h-[40vh] flex-col items-center justify-center text-center'>
                  <span className='flex size-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground'>
                    <KeyRound className='size-5' strokeWidth={1.75} />
                  </span>
                  <p className='mt-3 text-sm font-medium'>保险箱还是空的</p>
                  <p className='mt-1 text-xs text-muted-foreground'>
                    添加第一组凭证,所有敏感字段仅以密文存储在服务端
                  </p>
                  <Button
                    type='button'
                    onClick={openCreate}
                    className='mt-4 h-8 gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                  >
                    <Plus className='size-3.5' strokeWidth={1.75} />
                    新增凭证
                  </Button>
                </div>
              ) : filtered.length === 0 ? (
                <div className='py-16 text-center text-xs text-muted-foreground'>
                  没有匹配「{keyword.trim()}」的凭证
                </div>
              ) : (
                <div className='mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2'>
                  {filtered.map(({ item, accounts }) => (
                    <VaultItemCard
                      // 更新时间参与 key:保存后重挂载,清空卡片内的明文展示状态
                      key={`${item.id}-${item.updateTime ?? ''}`}
                      item={item}
                      accounts={accounts}
                      onEdit={() => openEdit(item)}
                      onAddEntry={() => openAddEntry(item)}
                      onDelete={() => setDeleteTarget(item)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {status === 'unlocked' && (
        <VaultItemDialog
          key={dialogEpoch}
          item={dialogTarget}
          focusNewEntry={dialogFocusNew}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onSaved={invalidateItems}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeleteTarget(null)
        }}
        title='删除凭证'
        desc={`确定删除「${deleteTarget?.title ?? ''}」吗?该分组下的所有账号与密钥密文将一并删除,不可恢复。`}
        confirmText='删除'
        cancelBtnText='取消'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (deleteTarget?.id != null) {
            deleteMutation.mutate([deleteTarget.id])
          }
        }}
      />
    </div>
  )
}
