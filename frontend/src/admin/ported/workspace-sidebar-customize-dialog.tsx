import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { Switch } from '@/admin/components/ui/switch'
import { Button } from '@/admin/components/ui/button'
import { Label } from '@/admin/components/ui/label'

/** 单个可配置入口的描述（与 workspace-sidebar 的分组数据同构） */
export interface CustomizeItem {
  id: string
  title: string
  description?: string
}

export interface CustomizeGroup {
  id: string
  label: string
  items: CustomizeItem[]
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: CustomizeGroup[]
  /** 当前偏好（hidden + 组内 order + collapsed），受控 */
  hidden: string[]
  order: Record<string, string[]>
  collapsed: string[]
  /** 任一偏好变更（弹窗内部只改 hidden/order；折叠在侧栏上直接点） */
  onChange: (next: { hidden: string[]; order: Record<string, string[]> }) => void
  onReset: () => void
  /** 保存到本机（弹窗内实时保存） */
  username?: string
}

// commit 时一并带上 collapsed 透传（折叠状态只在侧栏上改，弹窗不修改它）
type ChangePayload = { hidden: string[]; order: Record<string, string[]>; collapsed?: string[] }

/**
 * 「自定义工作台侧栏」弹窗：本机偏好（显隐 + 组内排序），按登录用户隔离。
 * 不做后台配置——这是个人工具的本机自定义。
 */
export function WorkspaceSidebarCustomizeDialog({
  open,
  onOpenChange,
  groups,
  hidden,
  order,
  collapsed,
  onChange,
  onReset,
  username,
}: Props) {
  const [saving, setSaving] = useState(false)

  // 受控值由父组件持有；这里只在提交时统一 save
  useEffect(() => {
    if (open) setSaving(false)
  }, [open])

  const commit = (next: ChangePayload) => {
    onChange(next)
    setSaving(true)
    // 延迟一帧写，避免高频点击时反复写 localStorage（体感无差别，写入合并）
    setTimeout(() => {
      import('@/admin/pw-lib/workspace-sidebar-prefs').then(({ savePrefs }) => {
        savePrefs(
          { hidden: next.hidden, order: next.order, collapsed: next.collapsed ?? collapsed },
          username
        )
        setSaving(false)
      })
    }, 200)
  }

  const toggleVisible = (id: string, visible: boolean) => {
    const nextHidden = visible ? hidden.filter((h) => h !== id) : [...hidden, id]
    commit({ hidden: nextHidden, order })
  }

  const move = (groupId: string, id: string, dir: -1 | 1) => {
    const current = order[groupId] ?? groups.find((g) => g.id === groupId)?.items.map((i) => i.id) ?? []
    const idx = current.indexOf(id)
    const target = idx + dir
    if (idx < 0 || target < 0 || target >= current.length) return
    const next = [...current]
    next.splice(idx, 1)
    next.splice(target, 0, id)
    commit({ hidden, order: { ...order, [groupId]: next } })
  }

  const reset = () => {
    onReset()
    toast.success('已恢复默认侧栏')
  }

  const totalShown = groups.reduce(
    (acc, g) => acc + g.items.filter((i) => !hidden.includes(i.id)).length,
    0
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            自定义工作台侧栏
            {saving && <Loader2 className='size-4 animate-spin text-muted-foreground' />}
          </DialogTitle>
          <DialogDescription>
            只影响本机当前账号（保存在浏览器），共显示 {totalShown} 项。隐藏的入口可随时在这里找回。
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-5'>
          {groups.map((group) => {
            const defaultIds = group.items.map((i) => i.id)
            const ordered = applyOrderLocal(defaultIds, order[group.id])
            return (
              <section key={group.id}>
                <h3 className='mb-2 text-xs font-medium tracking-wide text-muted-foreground'>
                  {group.label}
                </h3>
                <div className='space-y-1'>
                  {ordered.map((id) => {
                    const item = group.items.find((i) => i.id === id)
                    if (!item) return null
                    const visible = !hidden.includes(id)
                    return (
                      <div
                        key={id}
                        className='flex items-center justify-between gap-2 rounded-md border px-3 py-2'
                      >
                        <div className='flex min-w-0 items-center gap-3'>
                          <Switch
                            checked={visible}
                            onCheckedChange={(v) => toggleVisible(id, v)}
                            aria-label={visible ? `隐藏 ${item.title}` : `显示 ${item.title}`}
                          />
                          <Label className='min-w-0 cursor-default'>
                            <span className='block truncate text-sm font-normal'>{item.title}</span>
                            {item.description && (
                              <span className='block truncate text-xs text-muted-foreground'>
                                {item.description}
                              </span>
                            )}
                          </Label>
                        </div>
                        <div className='flex shrink-0 items-center gap-0.5'>
                          <Button
                            variant='ghost' size='icon' className='size-7'
                            aria-label={`上移 ${item.title}`}
                            disabled={ordered.indexOf(id) === 0}
                            onClick={() => move(group.id, id, -1)}
                          >
                            <ArrowUp className='size-3.5' />
                          </Button>
                          <Button
                            variant='ghost' size='icon' className='size-7'
                            aria-label={`下移 ${item.title}`}
                            disabled={ordered.indexOf(id) === ordered.length - 1}
                            onClick={() => move(group.id, id, 1)}
                          >
                            <ArrowDown className='size-3.5' />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        <div className='flex justify-end'>
          <Button variant='outline' size='sm' onClick={reset}>
            <RotateCcw className='size-3.5' />
            恢复默认
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function applyOrderLocal(defaultIds: string[], order: string[] | undefined): string[] {
  if (!order || order.length === 0) return defaultIds
  const known = order.filter((id) => defaultIds.includes(id))
  const rest = defaultIds.filter((id) => !known.includes(id))
  return [...known, ...rest]
}
