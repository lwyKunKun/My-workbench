import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteMenu, listMenu } from '@/admin/pw-api/menu'
import type { SysMenu } from '@/admin/pw-api/types'
import { menuTypeText, statusText } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { getIcon } from '@/admin/components/layout/data/icon-map'
import { PageShell } from '@/admin/components/layout/page-shell'
import { MenuDialog } from './components/menu-dialog'

interface TreeMenu extends SysMenu {
  level: number
  hasChildren: boolean
}

/** 扁平列表 → 树,再按展开状态拍平为行 */
function buildRows(items: SysMenu[], expanded: Set<number>): TreeMenu[] {
  const childrenMap = new Map<number, SysMenu[]>()
  const nodes = [...items].sort((a, b) => (a.orderNum ?? 0) - (b.orderNum ?? 0))
  for (const n of nodes) {
    const parent = n.parentId ?? 0
    const list = childrenMap.get(parent)
    if (list) list.push(n)
    else childrenMap.set(parent, [n])
  }
  // 根节点(parentId=0) + 父节点被搜索过滤掉的"孤儿"节点
  const roots: SysMenu[] = [...(childrenMap.get(0) ?? [])]
  for (const [k, v] of [...childrenMap.entries()]) {
    if (k !== 0 && !items.some((i) => i.menuId === k)) {
      roots.push(...v)
    }
  }
  const rows: TreeMenu[] = []
  const walk = (list: SysMenu[], level: number) => {
    for (const n of list) {
      const children = childrenMap.get(n.menuId!) ?? []
      const hasChildren = children.length > 0
      rows.push({ ...n, level, hasChildren })
      if (hasChildren && expanded.has(n.menuId!)) walk(children, level + 1)
    }
  }
  walk(roots, 0)
  return rows
}

type DialogState =
  | { type: null }
  | { type: 'add'; parentId?: number }
  | { type: 'edit'; menu: SysMenu }

export function MenuManagement() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState({ menuName: '', status: '' })
  const [dialog, setDialog] = useState<DialogState>({ type: null })
  const [deleteTarget, setDeleteTarget] = useState<SysMenu | null>(null)
  /** 空 Set = 全部展开 */
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

  const { data: menus, isLoading } = useQuery({
    queryKey: ['menus', search],
    queryFn: () =>
      listMenu(search.menuName ? { menuName: search.menuName } : undefined),
  })

  const allIds = useMemo(
    () => (menus ?? []).map((m) => m.menuId!).filter(Boolean),
    [menus]
  )
  // 空 Set 表示"全部展开"
  const activeExpanded = useMemo(
    () => (expanded.size === 0 ? new Set(allIds) : expanded),
    [expanded, allIds]
  )

  const rows = useMemo(
    () => buildRows(menus ?? [], activeExpanded),
    [menus, activeExpanded]
  )

  const deleteMutation = useMutation({
    mutationFn: (menuId: number) => deleteMenu(menuId),
    onSuccess: () => {
      toast.success('删除成功')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['menus'] })
      queryClient.invalidateQueries({ queryKey: ['menu-tree'] })
      queryClient.invalidateQueries({ queryKey: ['routers'] })
      // ⌘K 命令面板数据源与详情缓存同步失效，避免还能搜到已删除的菜单
      queryClient.invalidateQueries({ queryKey: ['admin-routers'] })
      queryClient.invalidateQueries({ queryKey: ['menu'] })
    },
  })

  const toggleExpand = (menuId: number) => {
    setExpanded((prev) => {
      const next = new Set(prev.size === 0 ? allIds : prev)
      if (next.has(menuId)) next.delete(menuId)
      else next.add(menuId)
      return next
    })
  }

  const renderIcon = (name?: string) => {
    const IconComp = getIcon(name === '#' ? '' : name)
    return <IconComp className='size-4 text-muted-foreground' />
  }

  return (
    <PageShell
      title='菜单管理'
      description='维护目录/菜单/按钮权限,变更同步到侧边栏导航'
      actions={
        <Button onClick={() => setDialog({ type: 'add', parentId: 0 })}>
          <Plus />
          新增菜单
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='菜单名称'
          className='w-48'
          value={search.menuName}
          onChange={(e) =>
            setSearch((s) => ({ ...s, menuName: e.target.value }))
          }
        />
        <Button
          variant='outline'
          onClick={() => setSearch({ menuName: '', status: '' })}
        >
          <RotateCcw />
          重置
        </Button>
      </div>

      <div className='-mx-4 flex-1 overflow-auto px-4 md:-mx-6 md:px-6'>
        <div className='min-w-[860px] rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>菜单名称</TableHead>
                <TableHead className='w-16'>图标</TableHead>
                <TableHead className='w-24'>类型</TableHead>
                <TableHead className='w-16'>排序</TableHead>
                <TableHead>路由地址</TableHead>
                <TableHead>权限标识</TableHead>
                <TableHead className='w-20'>状态</TableHead>
                <TableHead className='w-48 text-right'>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className='h-32 text-center'>
                    加载中...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className='h-32 text-center'>
                    暂无数据
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.menuId}>
                    <TableCell>
                      <div
                        className='flex items-center gap-1'
                        style={{ paddingLeft: row.level * 20 }}
                      >
                        {row.hasChildren ? (
                          <button
                            type='button'
                            onClick={() => toggleExpand(row.menuId!)}
                            className='rounded p-0.5 hover:bg-muted'
                            aria-label='展开/收起'
                          >
                            {activeExpanded.has(row.menuId!) ? (
                              <ChevronDown className='size-4' />
                            ) : (
                              <ChevronRight className='size-4' />
                            )}
                          </button>
                        ) : (
                          <span className='inline-block size-5' />
                        )}
                        {row.menuName}
                      </div>
                    </TableCell>
                    <TableCell>{renderIcon(row.icon)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.menuType === 'M'
                            ? 'secondary'
                            : row.menuType === 'F'
                              ? 'outline'
                              : 'default'
                        }
                      >
                        {row.menuType === 'M' && (
                          <FolderTree className='mr-1 size-3' />
                        )}
                        {menuTypeText[row.menuType ?? 'C']}
                      </Badge>
                    </TableCell>
                    <TableCell>{row.orderNum ?? 0}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.path || '-'}
                    </TableCell>
                    <TableCell className='font-mono text-xs text-muted-foreground'>
                      {row.perms || '-'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant='outline'
                        className={
                          row.status === '0'
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'text-muted-foreground'
                        }
                      >
                        {statusText[row.status ?? '0']}
                      </Badge>
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-1'>
                        {row.menuType !== 'F' && (
                          <Button
                            variant='ghost'
                            size='sm'
                            className='h-8 px-2 text-xs'
                            onClick={() =>
                              setDialog({ type: 'add', parentId: row.menuId })
                            }
                          >
                            <Plus className='size-3.5' />
                            新增
                          </Button>
                        )}
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs'
                          onClick={() => setDialog({ type: 'edit', menu: row })}
                        >
                          <Pencil className='size-3.5' />
                          编辑
                        </Button>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='h-8 px-2 text-xs text-destructive hover:text-destructive'
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className='size-3.5' />
                          删除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <MenuDialog
        open={dialog.type !== null}
        onOpenChange={(open) => !open && setDialog({ type: null })}
        menu={dialog.type === 'edit' ? dialog.menu : null}
        defaultParentId={dialog.type === 'add' ? dialog.parentId : undefined}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title='删除菜单'
        desc={`确定要删除菜单「${deleteTarget?.menuName ?? ''}」吗?包含子菜单时需先删除子菜单。`}
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() =>
          deleteTarget && deleteMutation.mutate(deleteTarget.menuId!)
        }
      />
    </PageShell>
  )
}
