import { useCallback, useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/admin/hooks/use-confirm'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronsDownUp, ChevronsUpDown, GripVertical } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Input } from '@/admin/components/ui/input'
import { cn } from '@/lib/utils'
import {
  addMenu,
  deleteMenu,
  listMenu,
  sortMenus,
  updateMenu,
  type SysMenu,
} from '../../api/system'

const TYPE_LABEL: Record<string, string> = { M: '目录', C: '菜单', F: '按钮' }

function parentKey(m: Pick<SysMenu, 'parentId'>): number {
  return m.parentId ?? 0
}

function buildTree(flat: SysMenu[]): SysMenu[] {
  const map = new Map<number, SysMenu>()
  flat.forEach((m) => map.set(m.menuId!, { ...m, children: [] }))
  const roots: SysMenu[] = []
  map.forEach((m) => {
    const pid = parentKey(m)
    if (!pid || !map.has(pid)) roots.push(m)
    else map.get(pid)!.children!.push(m)
  })
  const sortRec = (nodes: SysMenu[]) => {
    nodes.sort(
      (a, b) =>
        (a.orderNum ?? 0) - (b.orderNum ?? 0) || (a.menuId ?? 0) - (b.menuId ?? 0)
    )
    nodes.forEach((n) => n.children?.length && sortRec(n.children))
  }
  sortRec(roots)
  return roots
}

function flattenVisible(
  nodes: SysMenu[],
  depth = 0,
  open: Set<number>
): (SysMenu & { depth: number })[] {
  const out: (SysMenu & { depth: number })[] = []
  for (const n of nodes) {
    out.push({ ...n, depth })
    if (n.menuId && open.has(n.menuId) && n.children?.length) {
      out.push(...flattenVisible(n.children, depth + 1, open))
    }
  }
  return out
}

type Row = SysMenu & { depth: number }

function SortableRow({
  row,
  open,
  busy,
  onToggle,
  onAddChild,
  onEdit,
  onDelete,
}: {
  row: Row
  open: Set<number>
  busy: boolean
  onToggle: (id?: number) => void
  onAddChild: (id?: number) => void
  onEdit: (row: SysMenu) => void
  onDelete: (row: SysMenu) => void
}) {
  const id = row.menuId!
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  }

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={cn(
        'border-t border-border bg-card',
        isDragging && 'relative z-10 shadow-md ring-1 ring-ring/20'
      )}
    >
      <td className="w-10 p-1 text-muted-foreground">
        <button
          type="button"
          className="inline-flex size-8 cursor-grab items-center justify-center rounded-md hover:bg-muted active:cursor-grabbing"
          title="拖拽排序（仅同级）"
          disabled={busy}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </td>
      <td className="p-2">
        <button
          type="button"
          className="text-left"
          style={{ paddingLeft: row.depth * 16 }}
          onClick={() => onToggle(row.menuId)}
        >
          {row.children && row.children.length > 0
            ? open.has(row.menuId!)
              ? '▾ '
              : '▸ '
            : '· '}
          {row.menuName}
        </button>
      </td>
      <td className="p-2 text-xs">{TYPE_LABEL[row.menuType] || row.menuType}</td>
      <td className="p-2 tabular-nums">{row.orderNum ?? 0}</td>
      <td className="p-2 font-mono text-xs">{row.path || '—'}</td>
      <td className="max-w-[140px] truncate p-2 font-mono text-xs">
        {row.component || '—'}
      </td>
      <td className="max-w-[120px] truncate p-2 font-mono text-xs">
        {row.perms || '—'}
      </td>
      <td className="p-2 text-xs">{row.visible === '0' ? '显示' : '隐藏'}</td>
      <td className="space-x-1 whitespace-nowrap p-2">
        <Button size="xs" variant="outline" onClick={() => onAddChild(row.menuId)}>
          加子级
        </Button>
        <Button size="xs" variant="outline" onClick={() => onEdit(row)}>
          编辑
        </Button>
        <Button
          size="xs"
          variant="ghost"
          className="text-destructive"
          onClick={() => onDelete(row)}
        >
          删
        </Button>
      </td>
    </tr>
  )
}

export default function MenuPage() {
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [flat, setFlat] = useState<SysMenu[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [menuName, setMenuName] = useState('')
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [edit, setEdit] = useState<null | {
    mode: 'add' | 'edit'
    parentId?: number
    row?: SysMenu
  }>(null)
  const [form, setForm] = useState<SysMenu>({
    menuName: '',
    parentId: 0,
    orderNum: 0,
    path: '',
    component: '',
    menuType: 'C',
    visible: '0',
    status: '0',
    perms: '',
    icon: '#',
  })

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      const list = await listMenu({ menuName: menuName || undefined })
      setFlat(list)
      const tops = new Set<number>()
      list
        .filter((m) => !m.parentId || m.parentId === 0)
        .forEach((m) => m.menuId && tops.add(m.menuId))
      setOpen((prev) => (prev.size ? prev : tops))
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }, [menuName])

  useEffect(() => {
    load()
  }, [load])

  const tree = useMemo(() => buildTree(flat), [flat])
  const rows = useMemo(() => flattenVisible(tree, 0, open), [tree, open])
  const sortableIds = useMemo(
    () => rows.map((r) => r.menuId!).filter(Boolean),
    [rows]
  )

  function toggle(id?: number) {
    if (!id) return
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  /** 展开所有带 children 的目录/节点 */
  function expandAll() {
    const ids = new Set<number>()
    const walk = (nodes: SysMenu[]) => {
      for (const n of nodes) {
        if (n.menuId && n.children && n.children.length > 0) {
          ids.add(n.menuId)
          walk(n.children)
        }
      }
    }
    walk(tree)
    setOpen(ids)
  }

  function collapseAll() {
    setOpen(new Set())
  }

  /** 是否全部展开（所有带子级的节点都已展开） */
  const allExpanded = useMemo(() => {
    let all = true
    const walk = (nodes: SysMenu[]) => {
      for (const n of nodes) {
        if (n.menuId && n.children && n.children.length > 0) {
          if (!open.has(n.menuId)) all = false
          walk(n.children)
        }
      }
    }
    walk(tree)
    return all
  }, [tree, open])

  function openAdd(parentId = 0) {
    const siblings = flat.filter((m) => parentKey(m) === parentId)
    const maxOrder = siblings.reduce((n, m) => Math.max(n, m.orderNum ?? 0), 0)
    setForm({
      menuName: '',
      parentId,
      orderNum: maxOrder + 1,
      path: '',
      component: '',
      menuType: parentId === 0 ? 'M' : 'C',
      visible: '0',
      status: '0',
      perms: '',
      icon: '#',
    })
    setEdit({ mode: 'add', parentId })
  }

  function openEdit(row: SysMenu) {
    setForm({ ...row })
    setEdit({ mode: 'edit', row })
  }

  async function save() {
    setBusy(true)
    setMsg('')
    try {
      if (edit?.mode === 'add') await addMenu(form)
      else await updateMenu(form)
      setEdit(null)
      setMsg('已保存')
      await load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(row: SysMenu) {
    if (!row.menuId) return
    const ok = await confirm({
      title: '删除菜单',
      description: <>确定删除菜单「<span className="font-medium text-foreground">{row.menuName}</span>」？存在子菜单时将无法删除。</>,
      confirmText: '删除',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteMenu(row.menuId)
      setMsg('已删除')
      load()
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e))
    }
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const activeId = Number(active.id)
    const overId = Number(over.id)
    const a = flat.find((m) => m.menuId === activeId)
    const b = flat.find((m) => m.menuId === overId)
    if (!a || !b) return

    const pid = parentKey(a)
    if (pid !== parentKey(b)) {
      setMsg('')
      setErr('只能在同一父级下拖拽排序（跨级请用「编辑」改父菜单 ID）')
      return
    }

    const siblings = flat
      .filter((m) => parentKey(m) === pid)
      .slice()
      .sort(
        (x, y) =>
          (x.orderNum ?? 0) - (y.orderNum ?? 0) || (x.menuId ?? 0) - (y.menuId ?? 0)
      )

    const oldIndex = siblings.findIndex((m) => m.menuId === activeId)
    const newIndex = siblings.findIndex((m) => m.menuId === overId)
    if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return

    const reordered = arrayMove(siblings, oldIndex, newIndex)
    const updates = reordered.map((m, i) => ({
      menuId: m.menuId!,
      orderNum: i + 1,
      parentId: pid,
    }))

    // 乐观更新本地 orderNum
    const orderMap = new Map(updates.map((u) => [u.menuId, u.orderNum]))
    setFlat((prev) =>
      prev.map((m) =>
        m.menuId && orderMap.has(m.menuId)
          ? { ...m, orderNum: orderMap.get(m.menuId) }
          : m
      )
    )

    setBusy(true)
    setErr('')
    setMsg('')
    try {
      await sortMenus(updates)
      setMsg('排序已保存')
      // 静默核对服务端（不整表 loading，避免拖拽回弹感）
      void listMenu({ menuName: menuName || undefined })
        .then((list) => setFlat(list))
        .catch(() => {})
    } catch (e) {
      const tip = String(e instanceof Error ? e.message : e)
      setErr(
        tip.includes('405') || tip.includes('Not Allowed')
          ? '排序接口不可用（请重启后端以加载 /system/menu/sort）'
          : tip
      )
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell title="菜单管理" description="系统菜单与按钮权限 · 拖拽手柄可同级排序">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            按住左侧 <GripVertical className="inline size-3.5 align-text-bottom" />{' '}
            拖动，仅限同一父级内调整顺序；点击名称前箭头可收起/展开目录。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={allExpanded ? collapseAll : expandAll}
              title={allExpanded ? '全部收起' : '全部展开'}
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="size-4" />
                  收起
                </>
              ) : (
                <>
                  <ChevronsUpDown className="size-4" />
                  展开
                </>
              )}
            </Button>
            <Button size="sm" onClick={() => openAdd(0)}>
              ＋ 顶级目录
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Input
            className="max-w-[200px]"
            placeholder="菜单名称"
            value={menuName}
            onChange={(e) => setMenuName(e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={load} disabled={busy}>
            搜索
          </Button>
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}

        <div className="overflow-auto rounded-xl border border-border bg-card">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 p-2" />
                  <th className="p-2 text-left">名称</th>
                  <th className="p-2 text-left">类型</th>
                  <th className="p-2 text-left">排序</th>
                  <th className="p-2 text-left">路径</th>
                  <th className="p-2 text-left">组件</th>
                  <th className="p-2 text-left">权限</th>
                  <th className="p-2 text-left">可见</th>
                  <th className="p-2 text-left">操作</th>
                </tr>
              </thead>
              <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
                <tbody>
                  {rows.map((r) => (
                    <SortableRow
                      key={r.menuId}
                      row={r}
                      open={open}
                      busy={busy}
                      onToggle={toggle}
                      onAddChild={openAdd}
                      onEdit={openEdit}
                      onDelete={onDelete}
                    />
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="p-6 text-center text-muted-foreground"
                      >
                        {busy ? '加载中…' : '暂无菜单'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </SortableContext>
            </table>
          </DndContext>
        </div>

        {edit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setEdit(null)}
          >
            <div
              className="max-h-[90dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">
                {edit.mode === 'add' ? '新增菜单' : '编辑菜单'}
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">菜单名称</label>
                <Input
                  placeholder="如：用户管理"
                  value={form.menuName}
                  onChange={(e) => setForm({ ...form, menuName: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">菜单类型</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={form.menuType}
                    onChange={(e) => setForm({ ...form, menuType: e.target.value })}
                  >
                    <option value="M">目录 M</option>
                    <option value="C">菜单 C</option>
                    <option value="F">按钮 F</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    排序号
                    <span className="ms-1 font-normal text-muted-foreground/80">（越小越靠前）</span>
                  </label>
                  <Input
                    type="number"
                    placeholder="0"
                    value={form.orderNum ?? 0}
                    onChange={(e) =>
                      setForm({ ...form, orderNum: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  父菜单 ID
                  <span className="ms-1 font-normal text-muted-foreground/80">（0 = 顶级目录）</span>
                </label>
                <Input
                  type="number"
                  placeholder="0"
                  value={form.parentId ?? 0}
                  onChange={(e) =>
                    setForm({ ...form, parentId: Number(e.target.value) })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  路由路径 path
                  <span className="ms-1 font-normal text-muted-foreground/80">（如 system、user）</span>
                </label>
                <Input
                  placeholder="system"
                  value={form.path || ''}
                  onChange={(e) => setForm({ ...form, path: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  前端组件
                  <span className="ms-1 font-normal text-muted-foreground/80">（如 system/user/index）</span>
                </label>
                <Input
                  placeholder="system/user/index"
                  value={form.component || ''}
                  onChange={(e) => setForm({ ...form, component: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  权限标识 perms
                  <span className="ms-1 font-normal text-muted-foreground/80">（按钮鉴权，如 system:user:list）</span>
                </label>
                <Input
                  placeholder="system:user:list"
                  value={form.perms || ''}
                  onChange={(e) => setForm({ ...form, perms: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  图标 icon
                  <span className="ms-1 font-normal text-muted-foreground/80">（图标名或 #）</span>
                </label>
                <Input
                  placeholder="settings"
                  value={form.icon || ''}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">显示状态</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={form.visible || '0'}
                    onChange={(e) => setForm({ ...form, visible: e.target.value })}
                  >
                    <option value="0">显示</option>
                    <option value="1">隐藏</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">菜单状态</label>
                  <select
                    className="h-9 w-full rounded-xl border border-input bg-muted px-3 text-sm"
                    value={form.status || '0'}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="0">正常</option>
                    <option value="1">停用</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEdit(null)}>
                  取消
                </Button>
                <Button disabled={busy} onClick={save}>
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
