import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'

import type { VaultMetaStatus } from '@/admin/pw-api/vault'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { unlockVault, useVaultSession } from '../vault-session'
import { deriveMasterKey, verifyMasterKey } from '../vault-crypto'

interface VaultUnlockCardProps {
  /** 保险箱元信息(盐 + 校验密文),用于本地校验主密码 */
  meta: VaultMetaStatus
}

/** 状态 1b:已初始化但未解锁,输入主密码本地校验后派生密钥 */
export function VaultUnlockCard({ meta }: VaultUnlockCardProps) {
  const busy = useVaultSession((s) => s.busy)
  const setBusy = useVaultSession((s) => s.setBusy)
  const [password, setPassword] = useState('')

  const handleSubmit = async () => {
    if (busy || !password) return
    setBusy(true)
    try {
      const key = await deriveMasterKey(password, meta.kdfSalt)
      if (!verifyMasterKey(key, meta)) {
        toast.error('主密码错误')
        return
      }
      unlockVault(key)
      setPassword('')
    } catch {
      toast.error('校验材料异常,请检查保险箱数据')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='flex min-h-[60vh] items-center justify-center'>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void handleSubmit()
        }}
        className='w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'
      >
        <div className='flex flex-col items-center text-center'>
          <span className='flex size-11 items-center justify-center rounded-xl bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'>
            <KeyRound className='size-5' strokeWidth={1.75} />
          </span>
          <h2 className='mt-4 text-base font-semibold'>解锁密码箱</h2>
          <p className='mt-1.5 text-xs leading-5 text-muted-foreground'>
            输入全局保险箱主密码解锁。派生密钥仅存在于本机内存,
            15 分钟无操作将自动锁定。
          </p>
        </div>
        <div className='mt-5 space-y-2.5'>
          <Input
            type='password'
            autoComplete='current-password'
            placeholder='主密码'
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            autoFocus
            className='h-9 rounded-lg text-sm'
          />
          <Button
            type='submit'
            disabled={busy || !password}
            className='h-9 w-full rounded-lg bg-zinc-950 text-sm font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {busy ? '正在派生密钥…' : '解锁'}
          </Button>
        </div>
        {busy && (
          <p className='mt-2.5 text-center text-[11px] text-muted-foreground'>
            密钥派生中,约需 1~3 秒…
          </p>
        )}
      </form>
    </div>
  )
}
