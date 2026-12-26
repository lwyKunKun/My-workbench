import { useEffect, useMemo, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  addMenu,
  getMenu,
  menuTreeselect,
  updateMenu,
} from '@/admin/pw-api/menu'
import type { SysMenu, TreeSelect } from '@/admin/pw-api/types'
import { menuTypeText } from '@/admin/pw-lib/format'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'
import { Input } from '@/admin/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/admin/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

interface MenuDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 编辑目标,null 表示新增 */
  menu: SysMenu | null
  /** 新增时的默认父菜单 */
  defaultParentId?: number
}

interface FlatTreeOption {
  id: number
  label: string
  depth: number
}

function flattenTree(
  nodes: TreeSelect[],
  depth = 0,
  out: FlatTreeOption[] = []
): FlatTreeOption[] {
  for (const n of nodes) {
    out.push({ id: n.id, label: n.label, depth })
    if (n.children?.length) flattenTree(n.children, depth + 1, out)
  }
  return out
}

const schema = z.object({
  parentId: z.number({ message: '请选择上级菜单' }),
  menuType: z.enum(['M', 'C', 'F']),
  menuName: z.string().min(1, '请输入菜单名称').max(50, '菜单名称过长'),
  orderNum: z
    .string()
    .min(1, '请输入显示排序')
    .regex(/^\d+$/, '排序需为非负整数'),
  path: z.string().max(200, '路径过长').optional(),
  component: z.string().max(255, '组件路径过长').optional(),
  perms: z.string().max(100, '权限标识过长').optional(),
  icon: z.string().max(100).optional(),
  isFrame: z.enum(['0', '1']),
  isCache: z.enum(['0', '1']),
  visible: z.enum(['0', '1']),
  status: z.enum(['0', '1']),
})

export function MenuDialog({
  open,
  onOpenChange,
  menu,
  defaultParentId,
}: MenuDialogProps) {
  const isEdit = !!menu
  const queryClient = useQueryClient()

  const { data: tree } = useQuery({
    queryKey: ['menu-tree'],
    queryFn: menuTreeselect,
    enabled: open,
  })
  const { data: detail } = useQuery({
    queryKey: ['menu', menu?.menuId],
    queryFn: () => getMenu(menu!.menuId!),
    enabled: open && isEdit,
  })

  const parentOptions = useMemo(
    () => flattenTree(tree ?? []),
    [tree]
  )

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })
  const menuType = form.watch('menuType')

  const prevOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      return
    }
    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    if (isEdit && !detail && !menu) return
    if (!justOpened && form.formState.isDirty) return
    const source = isEdit ? (detail ?? menu) : null
    form.reset({
      parentId: source?.parentId ?? defaultParentId ?? 0,
      menuType: (source?.menuType ?? 'C') as 'M' | 'C' | 'F',
      menuName: source?.menuName ?? '',
      orderNum: String(source?.orderNum ?? 0),
      path: source?.path ?? '',
      component: source?.component ?? '',
      perms: source?.perms ?? '',
      icon: source?.icon ?? '',
      isFrame: String(source?.isFrame ?? 1) as '0' | '1',
      isCache: String(source?.isCache ?? 0) as '0' | '1',
      visible: (source?.visible ?? '0') as '0' | '1',
      status: (source?.status ?? '0') as '0' | '1',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, detail, menu, isEdit, defaultParentId])

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => {
      const payload: SysMenu = {
        parentId: values.parentId,
        menuType: values.menuType,
        menuName: values.menuName,
        orderNum: Number(values.orderNum),
        path: values.path ?? '',
        component: values.menuType === 'C' ? (values.component ?? '') : '',
        perms: values.menuType === 'F' || values.menuType === 'C' ? (values.perms ?? '') : '',
        icon: values.icon || '#',
        isFrame: Number(values.isFrame),
        isCache: Number(values.isCache),
        visible: values.visible,
        status: values.status,
      }
      return isEdit
        ? updateMenu({ menuId: menu!.menuId, ...payload })
        : addMenu(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menus'] })
      queryClient.invalidateQueries({ queryKey: ['menu'] })
      queryClient.invalidateQueries({ queryKey: ['menu-tree'] })
      queryClient.invalidateQueries({ queryKey: ['routers'] })
      queryClient.invalidateQueries({ queryKey: ['admin-routers'] })
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{isEdit ? '修改菜单' : '新增菜单'}</DialogTitle>
          <DialogDescription>
            目录/菜单变更会同步到左侧导航
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
            className='grid gap-4'
          >
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='parentId'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>上级菜单</FormLabel>
                    <Select
                      value={String(field.value ?? 0)}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder='请选择上级菜单' />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {parentOptions.map((opt) => (
                          <SelectItem key={opt.id} value={String(opt.id)}>
                            <span style={{ paddingLeft: opt.depth * 12 }}>
                              {opt.depth > 0 && '└ '}
                              {opt.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='menuType'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>菜单类型</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className='flex h-9 items-center gap-4'
                    >
                      {(['M', 'C', 'F'] as const).map((t) => (
                        <div key={t} className='flex items-center gap-1.5'>
                          <RadioGroupItem value={t} id={`menu-type-${t}`} />
                          <label
                            htmlFor={`menu-type-${t}`}
                            className='text-sm cursor-pointer'
                          >
                            {menuTypeText[t]}
                          </label>
                        </div>
                      ))}
                    </RadioGroup>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <FormField
                control={form.control}
                name='menuName'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>菜单名称</FormLabel>
                    <FormControl>
                      <Input placeholder='如:用户管理' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='orderNum'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>显示排序</FormLabel>
                    <FormControl>
                      <Input type='number' min={0} placeholder='0' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {menuType !== 'F' && (
              <FormField
                control={form.control}
                name='icon'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>菜单图标</FormLabel>
                    <FormControl>
                      <Input
                        placeholder='图标名,如 user / monitor / system(# 为无图标)'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {menuType !== 'F' && (
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <FormField
                  control={form.control}
                  name='isFrame'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>是否外链</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value='1'>否</SelectItem>
                          <SelectItem value='0'>是</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='isCache'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>是否缓存</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className='w-full'>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value='0'>缓存</SelectItem>
                          <SelectItem value='1'>不缓存</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name='path'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {menuType === 'F' ? '权限路由路径(选填)' : '路由地址'}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        menuType === 'F'
                          ? '如 /system/user'
                          : '如 user(顶级填 system;以 / 开头为绝对路由)'
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {menuType === 'C' && (
              <FormField
                control={form.control}
                name='component'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>组件路径</FormLabel>
                    <FormControl>
                      <Input placeholder='如 system/user/index' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {menuType !== 'M' && (
              <FormField
                control={form.control}
                name='perms'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>权限标识</FormLabel>
                    <FormControl>
                      <Input placeholder='如 system:user:list' {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {menuType !== 'F' && (
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <FormField
                  control={form.control}
                  name='visible'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>显示状态</FormLabel>
                      <RadioGroup
                        value={field.value}
                        onValueChange={field.onChange}
                        className='flex h-9 items-center gap-4'
                      >
                        <div className='flex items-center gap-1.5'>
                          <RadioGroupItem value='0' id='menu-visible-0' />
                          <label
                            htmlFor='menu-visible-0'
                            className='text-sm cursor-pointer'
                          >
                            显示
                          </label>
                        </div>
                        <div className='flex items-center gap-1.5'>
                          <RadioGroupItem value='1' id='menu-visible-1' />
                          <label
                            htmlFor='menu-visible-1'
                            className='text-sm cursor-pointer'
                          >
                            隐藏
                          </label>
                        </div>
                      </RadioGroup>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='status'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>菜单状态</FormLabel>
                      <RadioGroup
                        value={field.value}
                        onValueChange={field.onChange}
                        className='flex h-9 items-center gap-4'
                      >
                        <div className='flex items-center gap-1.5'>
                          <RadioGroupItem value='0' id='menu-status-0' />
                          <label
                            htmlFor='menu-status-0'
                            className='text-sm cursor-pointer'
                          >
                            正常
                          </label>
                        </div>
                        <div className='flex items-center gap-1.5'>
                          <RadioGroupItem value='1' id='menu-status-1' />
                          <label
                            htmlFor='menu-status-1'
                            className='text-sm cursor-pointer'
                          >
                            停用
                          </label>
                        </div>
                      </RadioGroup>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <div className='flex justify-end gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
                disabled={mutation.isPending}
              >
                取消
              </Button>
              <Button type='submit' disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className='animate-spin' />}
                确定
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
