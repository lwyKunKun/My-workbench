import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'

import { initVaultMeta, type VaultMetaStatus } from '@/admin/pw-api/vault'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { unlockVault, useVaultSession } from '../vault-session'
import { deriveMasterKey, encryptVerifyText, generateSalt } from '../vault-crypto'

interface VaultInitCardProps {
  /** 初始化成功回调(携带后端返回的元信息,用于回填查询缓存) */
  onInitialized: (meta: VaultMetaStatus) => void
}

/** 状态 1a:首次进入,设置全局保险箱主密码(零知识,不上传服务器) */
export function VaultInitCard({ onInitialized }: VaultInitCardProps) {
  const busy = useVaultSession((s) => s.busy)
  const setBusy = useVaultSession((s) => s.setBusy)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  const handleSubmit = async () => {
    if (busy) return
    if (password.length < 8) {
      toast.error('主密码至少 8 位')
      return
    }
    if (password !== confirm) {
      toast.error('两次输入的主密码不一致')
      return
    }
    setBusy(true)
    try {
      const salt = generateSalt()
      const key = await deriveMasterKey(password, salt)
      const { verifyCipher, verifyNonce } = encryptVerifyText(key)
      const meta = await initVaultMeta({ kdfSalt: salt, verifyCipher, verifyNonce })
      unlockVault(key)
      setPassword('')
      setConfirm('')
      onInitialized(meta)
    } catch {
      // API 失败由请求拦截器统一提示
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
          <h2 className='mt-4 text-base font-semibold'>初始化密码箱</h2>
          <p className='mt-1.5 text-xs leading-5 text-muted-foreground'>
            设置全局保险箱主密码,用于在本机加密所有账号与密钥。
            主密码不会上传服务器,
            <span className='font-medium text-foreground'>遗忘将无法找回任何数据</span>。
          </p>
        </div>
        <div className='mt-5 space-y-2.5'>
          <Input
            type='password'
            autoComplete='new-password'
            placeholder='主密码(至少 8 位)'
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            autoFocus
            className='h-9 rounded-lg text-sm'
          />
          <Input
            type='password'
            autoComplete='new-password'
            placeholder='再次输入主密码'
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            disabled={busy}
            className='h-9 rounded-lg text-sm'
          />
          <Button
            type='submit'
            disabled={busy}
            className='h-9 w-full rounded-lg bg-zinc-950 text-sm font-medium text-white shadow-none hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
          >
            {busy ? '正在派生密钥…' : '创建保险箱'}
          </Button>
        </div>
        {busy && (
          <p className='mt-2.5 text-center text-[11px] text-muted-foreground'>
            首次密钥派生约需 1~3 秒,请稍候…
          </p>
        )}
      </form>
    </div>
  )
}
