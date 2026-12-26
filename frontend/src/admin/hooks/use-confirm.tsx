import { useCallback, useRef, useState } from 'react'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'

export type ConfirmOptions = {
  title: string
  description?: React.ReactNode
  confirmText?: string
  cancelText?: string
  destructive?: boolean
}

type Pending = ConfirmOptions & {
  resolve: (ok: boolean) => void
}

/**
 * 命令式确认：const ok = await confirm({ title, description })
 * 需在 JSX 中渲染返回的 `dialog`。
 */
export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null)
  const [loading, setLoading] = useState(false)
  const pendingRef = useRef<Pending | null>(null)

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      const next: Pending = { ...opts, resolve }
      pendingRef.current = next
      setPending(next)
    })
  }, [])

  const close = useCallback((ok: boolean) => {
    const cur = pendingRef.current
    pendingRef.current = null
    setPending(null)
    setLoading(false)
    cur?.resolve(ok)
  }, [])

  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => {
        if (!open) close(false)
      }}
      title={pending?.title ?? ''}
      desc={(pending?.description ?? '') as React.JSX.Element | string}
      confirmText={pending?.confirmText ?? '确定'}
      cancelBtnText={pending?.cancelText ?? '取消'}
      destructive={pending?.destructive ?? true}
      isLoading={loading}
      handleConfirm={() => {
        close(true)
      }}
    />
  )

  return { confirm, dialog, setLoading }
}
