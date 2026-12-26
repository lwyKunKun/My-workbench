import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/admin/components/ui/button'
import { Checkbox } from '@/admin/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/admin/components/ui/form'

const items = [
  {
    id: 'recents',
    label: '最近使用',
  },
  {
    id: 'home',
    label: '首页',
  },
  {
    id: 'applications',
    label: '应用',
  },
  {
    id: 'desktop',
    label: '桌面',
  },
  {
    id: 'downloads',
    label: '下载',
  },
  {
    id: 'documents',
    label: '文档',
  },
] as const

const displayFormSchema = z.object({
  items: z.array(z.string()).refine((value) => value.some((item) => item), {
    message: '至少选择一项。',
  }),
})

type DisplayFormValues = z.infer<typeof displayFormSchema>

/** 显示偏好持久化到本机 localStorage，保存后刷新仍回显 */
const STORAGE_KEY = 'wb_admin_display_prefs'

function loadPrefs(): Partial<DisplayFormValues> {
  const fallback: Partial<DisplayFormValues> = {
    items: ['recents', 'home'],
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<DisplayFormValues>
    return Array.isArray(saved.items) && saved.items.length > 0
      ? saved
      : fallback
  } catch {
    return fallback
  }
}

export function DisplayForm() {
  const form = useForm<DisplayFormValues>({
    resolver: zodResolver(displayFormSchema),
    defaultValues: loadPrefs(),
  })

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((data) => {
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
          } catch {
            // localStorage 不可用时静默降级为仅本次会话生效
          }
          toast.success('显示偏好已保存（保存在本机）')
        })}
        className='space-y-8'
      >
        <FormField
          control={form.control}
          name='items'
          render={() => (
            <FormItem>
              <div className='mb-4'>
                <FormLabel className='text-base'>侧边栏</FormLabel>
                <FormDescription>
                  选择要在侧边栏中展示的项目。
                </FormDescription>
              </div>
              {items.map((item) => (
                <FormField
                  key={item.id}
                  control={form.control}
                  name='items'
                  render={({ field }) => {
                    return (
                      <FormItem
                        key={item.id}
                        className='flex flex-row items-start'
                      >
                        <FormControl>
                          <Checkbox
                            checked={field.value?.includes(item.id)}
                            onCheckedChange={(checked) => {
                              return checked
                                ? field.onChange([...field.value, item.id])
                                : field.onChange(
                                    field.value?.filter(
                                      (value) => value !== item.id
                                    )
                                  )
                            }}
                          />
                        </FormControl>
                        <FormLabel className='font-normal'>
                          {item.label}
                        </FormLabel>
                      </FormItem>
                    )
                  }}
                />
              ))}
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type='submit'>保存显示偏好</Button>
      </form>
    </Form>
  )
}
