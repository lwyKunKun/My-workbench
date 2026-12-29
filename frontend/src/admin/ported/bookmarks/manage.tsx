import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bookmark as BookmarkIcon,
  ExternalLink,
  Folder,
  FolderPlus,
  Inbox,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  aiBatchOrganizeBookmarks,
  aiSuggestBookmark,
  createBookmark,
  createBookmarkCategory,
  deleteBookmark,
  deleteBookmarkCategory,
  listBookmarkCategories,
  listBookmarks,
  previewBookmark,
  renameBookmarkCategory,
  reportBookmarkOpen,
  toggleBookmarkPin,
  updateBookmark,
  type Bookmark,
  type BookmarkCategory,
  type BookmarkSaveParams,
} from '@/admin/api/bookmark'
import { PageShell } from '@/admin/components/layout/page-shell'
import { ServerPagination } from '@/admin/components/data-table/server-pagination'
import { formatFullTime, formatShortDate, SiteIcon } from './shared'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { Badge } from '@/admin/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/admin/components/ui/table'
import { Textarea } from '@/admin/components/ui/textarea'
import { Switch } from '@/admin/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/admin/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'

type CatFilter = 'all' | 'pinned' | 'uncategorized' | `cat:${number}`
type SortKey = 'default' | 'mostOpened' | 'recentOpened' | 'recentAdded' | 'title'

interface FormState {
  url: string
  title: string
  translatedTitle: string
  newCategoryName: string // AI 建议的待新建分类名（categoryId === '__new__' 时随保存一并创建）
  categoryId: string // 'none' 表示未分类，'__new__' 表示采用 newCategoryName 新建分类
  tags: string
  favicon: string
  description: string
  translatedDescription: string
  pinned: boolean
}

const EMPTY_FORM: FormState = {
  url: '',
  title: '',
  translatedTitle: '',
  newCategoryName: '',
  categoryId: 'none',
  tags: '',
  favicon: '',
  description: '',
  translatedDescription: '',
  pinned: false,
}

/** 网页收藏管理页（管理后台侧栏入口；分类 + 增删改 + 置顶 + 自动抓取 + 书签 HTML 导入） */
export function BookmarkManagePage() {
  const queryClient = useQueryClient()
  const [catFilter, setCatFilter] = useState<CatFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('default')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Bookmark | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  // latest-wins 序号 + 会话序号 + 当前网址 ref：只有最后一次请求的结果允许回填，旧响应绝不污染当前表单
  const aiSeqRef = useRef(0)
  const previewSeqRef = useRef(0)
  const sessionRef = useRef(0)
  const formUrlRef = useRef('')
  const blurTimerRef = useRef<number | null>(null)

  useEffect(() => () => clearBlurTimer(), [])

  const clearBlurTimer = () => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current)
      blurTimerRef.current = null
    }
  }

  // 所有关闭路径统一入口（受控 Dialog 下「取消」按钮直接 setFormOpen 不会触发 onOpenChange，必须显式收口）
  const closeForm = () => {
    sessionRef.current += 1
    aiSeqRef.current += 1
    previewSeqRef.current += 1
    clearBlurTimer()
    setPreviewLoading(false)
    setAiLoading(false)
    setFormOpen(false)
  }

  const [batchAiLoading, setBatchAiLoading] = useState(false)
  const [batchProgress, setBatchProgress] = useState('')
  const [pageNum, setPageNum] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [previewHint, setPreviewHint] = useState<{ ok: boolean; text: string } | null>(null)
  const autoFetchedUrlRef = useRef('')

  const [categoryDialog, setCategoryDialog] = useState<{
    mode: 'create' | 'rename'
    id?: number
    name: string
    fromForm?: boolean
  } | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<BookmarkCategory | null>(null)
  const [deletingBookmark, setDeletingBookmark] = useState<Bookmark | null>(null)

  const { data: categories = [] } = useQuery({
    queryKey: ['bookmarkCategories'],
    queryFn: listBookmarkCategories,
  })
  const { data: bookmarks = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: listBookmarks,
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
    void queryClient.invalidateQueries({ queryKey: ['bookmarkCategories'] })
  }

  const saveMutation = useMutation({
    mutationFn: (vars: { id?: number; data: BookmarkSaveParams }) =>
      vars.id != null ? updateBookmark(vars.id, vars.data) : createBookmark(vars.data),
    onSuccess: (saved, vars) => {
      toast.success(vars.id != null ? `「${saved.title}」已保存修改` : `已收藏「${saved.title}」`)
      closeForm()
      invalidateAll()
    },
    onError: (e: Error) => toast.error(e.message || '保存失败'),
  })

  const deleteBookmarkMutation = useMutation({
    mutationFn: (id: number) => deleteBookmark(id),
    onSuccess: () => {
      toast.success('已删除该收藏')
      setDeletingBookmark(null)
      invalidateAll()
    },
    onError: (e: Error) => toast.error(e.message || '删除失败'),
  })

  const pinMutation = useMutation({
    mutationFn: (vars: { id: number; pinned: boolean }) => toggleBookmarkPin(vars.id, vars.pinned),
    onSuccess: (saved) => {
      queryClient.setQueryData<Bookmark[]>(['bookmarks'], (old) =>
        old?.map((b) => (b.id === saved.id ? saved : b))
      )
    },
    onError: (e: Error) => {
      toast.error(e.message || '置顶操作失败')
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
    },
  })

  const categoryMutation = useMutation({
    mutationFn: (vars: { mode: 'create' | 'rename'; id?: number; name: string }) =>
      vars.mode === 'create'
        ? createBookmarkCategory(vars.name)
        : renameBookmarkCategory(vars.id!, vars.name),
    onSuccess: (saved, vars) => {
      toast.success(vars.mode === 'create' ? `已新建分类「${saved.name}」` : '分类已重命名')
      setCategoryDialog(null)
      void queryClient.invalidateQueries({ queryKey: ['bookmarkCategories'] })
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
      if (categoryDialog?.fromForm && vars.mode === 'create') {
        setForm((prev) => ({ ...prev, categoryId: String(saved.id) }))
      }
    },
    onError: (e: Error) => toast.error(e.message || '分类保存失败'),
  })

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: number) => deleteBookmarkCategory(id),
    onSuccess: (res) => {
      toast.success(
        res.movedToUncategorized > 0
          ? `分类已删除，${res.movedToUncategorized} 个网页已移入「未分类」`
          : '分类已删除'
      )
      if (deletingCategory && catFilter === `cat:${deletingCategory.id}`) setCatFilter('all')
      setDeletingCategory(null)
      invalidateAll()
    },
    onError: (e: Error) => toast.error(e.message || '删除分类失败'),
  })

  const counts = useMemo(() => {
    const perCat = new Map<number, number>()
    let uncategorized = 0
    let pinned = 0
    for (const b of bookmarks) {
      if (b.pinned) pinned++
      if (b.categoryId == null) uncategorized++
      else perCat.set(b.categoryId, (perCat.get(b.categoryId) ?? 0) + 1)
    }
    return { all: bookmarks.length, pinned, uncategorized, perCat }
  }, [bookmarks])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const list = bookmarks.filter((b) => {
      if (catFilter === 'pinned' && !b.pinned) return false
      if (catFilter === 'uncategorized' && b.categoryId != null) return false
      if (catFilter.startsWith('cat:') && b.categoryId !== Number(catFilter.slice(4))) return false
      if (kw) {
        const hay = `${b.title} ${b.translatedTitle} ${b.url} ${b.description} ${b.translatedDescription} ${b.domain} ${b.categoryName ?? ''} ${b.tags.join(' ')}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    const time = (s: string | null) => (s ? Date.parse(s) || 0 : 0)
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'zh-CN')
      if (sortBy === 'mostOpened') {
        return b.openCount - a.openCount || time(b.lastOpenTime) - time(a.lastOpenTime)
      }
      if (sortBy === 'recentOpened') {
        return time(b.lastOpenTime) - time(a.lastOpenTime) || b.openCount - a.openCount
      }
      if (sortBy === 'recentAdded') {
        return time(b.createTime) - time(a.createTime)
      }
      // 默认常用优先：置顶在前，其次按打开次数与最近打开
      return (
        Number(b.pinned) - Number(a.pinned) ||
        b.openCount - a.openCount ||
        time(b.lastOpenTime) - time(a.lastOpenTime) ||
        time(b.createTime) - time(a.createTime)
      )
    })
  }, [bookmarks, catFilter, keyword, sortBy])


  /** 点击网址新标签页打开，同时乐观更新次数并静默上报后端 */
  const handleOpen = (b: Bookmark) => {
    const nowIso = new Date().toISOString()
    queryClient.setQueryData<Bookmark[]>(['bookmarks'], (old) =>
      old?.map((item) =>
        item.id === b.id ? { ...item, openCount: item.openCount + 1, lastOpenTime: nowIso } : item
      )
    )
    reportBookmarkOpen(b.id)
      .then((saved) => {
        queryClient.setQueryData<Bookmark[]>(['bookmarks'], (old) =>
          old?.map((item) => (item.id === saved.id ? saved : item))
        )
      })
      .catch(() => {
        // 统计失败不影响网页打开
      })
  }

  const runAiSuggest = async (
    silent = false,
    override?: { title?: string; description?: string; url?: string }
  ) => {
    const url = (override?.url ?? form.url).trim()
    if (!url) {
      if (!silent) toast.error('请先输入网页地址再进行 AI 整理')
      return
    }
    const inputTitle = (override?.title ?? form.title).trim()
    const inputDesc = (override?.description ?? form.description).trim()
    const session = sessionRef.current
    const seq = ++aiSeqRef.current
    setAiLoading(true)
    try {
      const res = await aiSuggestBookmark({ url, title: inputTitle, description: inputDesc })
      if (seq !== aiSeqRef.current || session !== sessionRef.current || formUrlRef.current.trim() !== url) return
      setForm((prev) => {
        if (prev.url.trim() !== url) return prev
        // 分类：仅在用户尚未选择具体分类时回填 AI 建议
        let categoryId = prev.categoryId
        let newCategoryName = prev.newCategoryName
        if (prev.categoryId === 'none') {
          if (res.categoryId != null) {
            categoryId = String(res.categoryId)
            newCategoryName = ''
          } else if (res.isNewCategory && res.categoryName) {
            categoryId = '__new__'
            newCategoryName = res.categoryName
          }
        }

        // 标签：自动模式只补空；手动点「AI 整理」时在原有基础上合并新标签
        let tags = prev.tags
        if (res.tags.length > 0) {
          if (!prev.tags.trim()) {
            tags = res.tags.join(', ')
          } else if (!silent) {
            const parts = prev.tags.split(/[,，、;；]+/).map((t) => t.trim()).filter(Boolean)
            for (const t of res.tags) if (!parts.includes(t)) parts.push(t)
            tags = parts.join(', ')
          }
        }

        // 原标题始终保留在 title；中文译名写入 translatedTitle（展示在原标题下方）
        let title = prev.title
        let translatedTitle = prev.translatedTitle
        // 仅当标题为空时用 AI 返回的原标题补齐（AI 的 title 即为原标题，不再用中文覆盖）
        if (!prev.title.trim() && res.title) {
          title = res.title
        }
        if (res.translatedTitle) {
          if (!silent || !prev.translatedTitle.trim()) {
            translatedTitle = res.translatedTitle
          }
        }

        // 原描述始终保留；中文译名写入 translatedDescription
        let description = prev.description
        let translatedDescription = prev.translatedDescription
        if (!prev.description.trim() && res.description) {
          description = res.description
        }
        if (res.translatedDescription) {
          if (!silent || !prev.translatedDescription.trim()) {
            translatedDescription = res.translatedDescription
          }
        }
        return { ...prev, categoryId, newCategoryName, tags, title, translatedTitle, description, translatedDescription }
      })

      const parts: string[] = []
      if (res.categoryName) parts.push(`分类「${res.categoryName}」${res.isNewCategory ? '（保存时新建）' : ''}`)
      if (res.tags.length > 0) parts.push(`${res.tags.length} 个标签`)
      if (res.translatedTitle) parts.push('外文标题中文译名')
      if (res.translatedDescription) parts.push('英文备注中文译名')
      if (seq === aiSeqRef.current && formUrlRef.current.trim() === url && session === sessionRef.current) {
        setPreviewHint({
          ok: true,
          text: parts.length > 0 ? `AI 已整理：${parts.join('、')}（${res.modelName}）` : `AI 已整理完成（${res.modelName}）`,
        })
      }
    } catch (e) {
      if (seq !== aiSeqRef.current || session !== sessionRef.current) return
      const msg = e instanceof Error ? e.message : 'AI 整理失败，请稍后重试'
      if (!silent) toast.error(msg)
      if (formUrlRef.current.trim() === url) {
        setPreviewHint({ ok: false, text: `${msg}（不影响手动填写保存）` })
      }
    } finally {
      if (seq === aiSeqRef.current && session === sessionRef.current) {
        setAiLoading(false)
      }
    }
  }

  const runBatchOrganize = async () => {
    if (batchAiLoading) return
    setBatchAiLoading(true)
    setBatchProgress('正在分析…')
    let totalProcessed = 0
    let totalFailed = 0
    let prevRemaining = Number.POSITIVE_INFINITY
    try {
      for (let round = 0; round < 15; round++) {
        const res = await aiBatchOrganizeBookmarks(20)
        totalProcessed += res.processed
        totalFailed += res.failed
        setBatchProgress(`AI 整理中 (${totalProcessed})…`)
        await queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
        if (res.remaining <= 0 || res.requested === 0) break
        // 没有进展或剩余未减少时停止，防止死循环
        if (res.remaining >= prevRemaining) break
        prevRemaining = res.remaining
      }
      void queryClient.invalidateQueries({ queryKey: ['bookmarkCategories'] })
      if (totalProcessed > 0) {
        toast.success(`AI 批量整理完成：已补全/翻译 ${totalProcessed} 个网页`, { duration: 5000 })
      } else if (totalFailed > 0) {
        toast.error('AI 批量整理未完成，请检查「模型中心 → 功能模型」中「网页收藏整理」的模型绑定')
      } else {
        toast.info('当前没有需要整理的网页（未分类 / 缺标签 / 外文标题未翻译）')
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'AI 批量整理失败')
    } finally {
      setBatchAiLoading(false)
      setBatchProgress('')
      invalidateAll()
    }
  }

  const runPreview = async (autoOnly = false, targetUrl?: string) => {
    clearBlurTimer()
    const url = (targetUrl ?? form.url).trim()
    if (!url) return
    if (autoOnly && autoFetchedUrlRef.current === url) return
    if (autoOnly) autoFetchedUrlRef.current = url
    const session = sessionRef.current
    const seq = ++previewSeqRef.current
    aiSeqRef.current += 1 // 新抓取开始后，使此前在途的 AI 整理结果失效
    setAiLoading(false)
    setPreviewLoading(true)
    try {
      const res = await previewBookmark(url)
      if (seq !== previewSeqRef.current || session !== sessionRef.current || formUrlRef.current.trim() !== url) return
      const nextTitle = form.title.trim() ? form.title : res.title || ''
      const nextDesc = form.description.trim() ? form.description : res.description || ''
      setForm((prev) => {
        if (prev.url.trim() !== url) return prev
        return {
          ...prev,
          title: prev.title.trim() ? prev.title : res.title || prev.title,
          description: prev.description.trim() ? prev.description : res.description || prev.description,
          favicon: res.favicon || prev.favicon,
        }
      })
      if (formUrlRef.current.trim() === url) {
        setPreviewHint({ ok: res.fetchOk, text: res.message })
      }
      // 网页信息抓取成功后，自动衔接 AI 生成分类、标签并翻译外文标题（失败只温柔提示不打断）
      if (res.fetchOk && (nextTitle || url) && seq === previewSeqRef.current && session === sessionRef.current) {
        void runAiSuggest(true, { title: nextTitle, description: nextDesc, url })
      }
    } catch (e) {
      if (seq === previewSeqRef.current && session === sessionRef.current && formUrlRef.current.trim() === url) {
        setPreviewHint({
          ok: false,
          text: e instanceof Error ? e.message : '暂时无法自动获取，请手动填写标题',
        })
      }
    } finally {
      if (seq === previewSeqRef.current && session === sessionRef.current) {
        setPreviewLoading(false)
      }
    }
  }

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      categoryId: catFilter.startsWith('cat:') ? catFilter.slice(4) : 'none',
    })
    setPreviewHint(null)
    autoFetchedUrlRef.current = ''
    sessionRef.current += 1
    aiSeqRef.current += 1
    previewSeqRef.current += 1
    clearBlurTimer()
    setPreviewLoading(false)
    setAiLoading(false)
    formUrlRef.current = ''
    setFormOpen(true)
  }

  const openEdit = (b: Bookmark) => {
    setEditing(b)
    setForm({
      url: b.url,
      title: b.title,
      translatedTitle: b.translatedTitle || '',
      newCategoryName: '',
      categoryId: b.categoryId == null ? 'none' : String(b.categoryId),
      tags: b.tags.join(', '),
      favicon: b.favicon,
      description: b.description,
      translatedDescription: b.translatedDescription || '',
      pinned: b.pinned,
    })
    setPreviewHint(null)
    autoFetchedUrlRef.current = b.url
    sessionRef.current += 1
    aiSeqRef.current += 1
    previewSeqRef.current += 1
    clearBlurTimer()
    setPreviewLoading(false)
    setAiLoading(false)
    formUrlRef.current = b.url
    setFormOpen(true)
  }

  /** 与后端 normalizeUrl 对齐的轻量规范化，用于前端重复提示 */
  const normalizeBookmarkUrl = (raw: string): string | null => {
    let u = raw.trim()
    if (!u) return null
    if (
      (u.startsWith('<') && u.endsWith('>')) ||
      (u.startsWith('"') && u.endsWith('"')) ||
      (u.startsWith("'") && u.endsWith("'"))
    ) {
      u = u.slice(1, -1).trim()
    }
    if (!/^https?:\/\//i.test(u)) {
      u = u.startsWith('//') ? `https:${u}` : `https://${u}`
    }
    try {
      const parsed = new URL(u)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
      if (!parsed.hostname) return null
      const host = parsed.hostname.toLowerCase()
      let port = parsed.port
      if ((parsed.protocol === 'http:' && port === '80') || (parsed.protocol === 'https:' && port === '443')) {
        port = ''
      }
      let path = parsed.pathname || ''
      if (!path || path === '/') path = ''
      else path = path.replace(/\/+$/, '')
      const query = parsed.search && parsed.search !== '?' ? parsed.search : ''
      return `${parsed.protocol}//${host}${port ? `:${port}` : ''}${path}${query}`
    } catch {
      return null
    }
  }

  const findDuplicateBookmark = (rawUrl: string, excludeId?: number) => {
    const canonical = normalizeBookmarkUrl(rawUrl)
    if (!canonical) return null
    return (
      bookmarks.find((b) => {
        if (excludeId != null && b.id === excludeId) return false
        if (b.url === canonical) return true
        const other = normalizeBookmarkUrl(b.url)
        return other != null && other === canonical
      }) ?? null
    )
  }

  const submitForm = () => {
    if (!form.url.trim()) {
      toast.error('请输入网页地址')
      return
    }
    // 前端先做一次规范化后的重复校验，给出即时提示（后端仍会再拦一次）
    const dup = findDuplicateBookmark(form.url, editing?.id)
    if (dup) {
      toast.error(`该网址已收藏为「${dup.title}」，请勿重复添加`)
      return
    }
    saveMutation.mutate({
      id: editing?.id,
      data: {
        url: form.url.trim(),
        title: form.title.trim(),
        translatedTitle: form.translatedTitle.trim(),
        categoryId:
          form.categoryId === 'none' || form.categoryId === '__new__' ? null : Number(form.categoryId),
        newCategoryName: form.categoryId === '__new__' ? form.newCategoryName : undefined,
        tags: form.tags,
        favicon: form.favicon.trim(),
        description: form.description.trim(),
        translatedDescription: form.translatedDescription.trim(),
        pinned: form.pinned,
      },
    })
  }

  const totalFiltered = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize))
  const safePageNum = Math.min(pageNum, totalPages)
  const paged = useMemo(() => {
    const start = (safePageNum - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, safePageNum, pageSize])

  // 筛选条件变化时回到第 1 页
  useEffect(() => {
    setPageNum(1)
  }, [catFilter, keyword, sortBy])

  const activeCategoryName =
    catFilter === 'all'
      ? '全部收藏'
      : catFilter === 'pinned'
        ? '置顶常用'
        : catFilter === 'uncategorized'
          ? '未分类'
          : categories.find((c) => `cat:${c.id}` === catFilter)?.name ?? '分类'

  const renderTags = (b: Bookmark) => {
    if (b.tags.length === 0) return null
    const maxShow = 2
    const visible = b.tags.slice(0, maxShow)
    const rest = b.tags.length - visible.length
    return (
      <div className='flex max-w-[12.5rem] flex-wrap content-center gap-1' title={b.tags.join('、')}>
        {visible.map((t) => (
          <span
            key={t}
            className='inline-flex max-w-full items-center truncate rounded-full border border-border/70 bg-muted/40 px-2 py-0 text-[11px] leading-5 text-muted-foreground'
          >
            {t}
          </span>
        ))}
        {rest > 0 && (
          <span className='inline-flex items-center rounded-full border border-dashed border-border/70 bg-background px-1.5 py-0 text-[11px] leading-5 text-muted-foreground'>
            +{rest}
          </span>
        )}
      </div>
    )
  }

  return (
    <PageShell
      title='网页收藏'
      description={`汇总常用网页，分类 + 搜索快速找到（共 ${counts.all} 个网页）`}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            variant='outline'
            onClick={() => void runBatchOrganize()}
            disabled={batchAiLoading}
            title='自动整理未分类、缺标签的外文网页：补分类与标签并翻译外文标题'
          >
            {batchAiLoading ? <Loader2 className='animate-spin' /> : <Sparkles />}
            {batchAiLoading ? batchProgress : 'AI 批量整理'}
          </Button>
          <Button
            variant='outline'
            onClick={() => setCategoryDialog({ mode: 'create', name: '' })}
          >
            <FolderPlus /> 新建分类
          </Button>
          <Button onClick={openCreate}>
            <Plus /> 新增网页
          </Button>
        </div>
      }
    >
      <div className='flex flex-col gap-4 lg:flex-row lg:items-start'>
        {/* 左侧分类目录 */}
        <aside className='w-full shrink-0 rounded-xl border bg-card p-2 lg:w-60' aria-label='收藏分类目录'>
          <p className='px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted-foreground'>分类目录</p>
          <div className='space-y-0.5'>
            {(
              [
                { key: 'all', label: '全部收藏', icon: BookmarkIcon, count: counts.all },
                { key: 'pinned', label: '置顶常用', icon: Pin, count: counts.pinned },
                { key: 'uncategorized', label: '未分类', icon: Inbox, count: counts.uncategorized },
              ] as const
            ).map((item) => {
              const Icon = item.icon
              const active = catFilter === item.key
              return (
                <button
                  key={item.key}
                  type='button'
                  onClick={() => setCatFilter(item.key)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${
                    active ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-accent'
                  }`}
                >
                  <Icon className='size-4 shrink-0' />
                  <span className='flex-1 truncate text-left'>{item.label}</span>
                  <span className='text-xs text-muted-foreground'>{item.count}</span>
                </button>
              )
            })}
          </div>

          <div className='my-2 border-t' />
          <div className='space-y-0.5'>
            {categories.length === 0 ? (
              <p className='px-2.5 py-3 text-xs text-muted-foreground'>
                还没有自定义分类，可点上方「新建分类」，或新增网页时由 AI 自动建议分类。
              </p>
            ) : (
              categories.map((c) => {
                const key: CatFilter = `cat:${c.id}`
                const active = catFilter === key
                return (
                  <div
                    key={c.id}
                    className={`group flex items-center rounded-lg transition ${
                      active ? 'bg-primary/10 text-primary' : 'hover:bg-accent'
                    }`}
                  >
                    <button
                      type='button'
                      onClick={() => setCatFilter(key)}
                      className='flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-sm'
                    >
                      <Folder className='size-4 shrink-0' />
                      <span className={`flex-1 truncate text-left ${active ? 'font-medium' : ''}`} title={c.name}>
                        {c.name}
                      </span>
                      <span className='text-xs text-muted-foreground'>
                        {counts.perCat.get(c.id) ?? 0}
                      </span>
                    </button>
                    <div className='flex shrink-0 items-center pr-1.5 opacity-60 transition group-hover:opacity-100'>
                      <button
                        type='button'
                        title={`重命名分类「${c.name}」`}
                        aria-label={`重命名分类 ${c.name}`}
                        onClick={() => setCategoryDialog({ mode: 'rename', id: c.id, name: c.name })}
                        className='rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground'
                      >
                        <Pencil className='size-3.5' />
                      </button>
                      <button
                        type='button'
                        title={`删除分类「${c.name}」`}
                        aria-label={`删除分类 ${c.name}`}
                        onClick={() => setDeletingCategory(c)}
                        className='rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive'
                      >
                        <Trash2 className='size-3.5' />
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {/* 右侧收藏列表 */}
        <div className='min-w-0 flex-1 space-y-4'>
          <div className='space-y-3 rounded-xl border bg-card p-3'>
            <div className='flex flex-wrap items-center gap-2'>
              <div className='relative min-w-52 flex-1'>
                <Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder='搜索标题、网址、备注、标签…'
                  className='pl-8 pr-8'
                  aria-label='搜索网页收藏'
                />
                {keyword && (
                  <button
                    type='button'
                    onClick={() => setKeyword('')}
                    aria-label='清空搜索词'
                    className='absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground'
                  >
                    <X className='size-3.5' />
                  </button>
                )}
              </div>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                <SelectTrigger className='w-32' aria-label='收藏排序方式'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='default'>常用优先</SelectItem>
                  <SelectItem value='mostOpened'>最常打开</SelectItem>
                  <SelectItem value='recentOpened'>最近打开</SelectItem>
                  <SelectItem value='recentAdded'>最近收藏</SelectItem>
                  <SelectItem value='title'>标题排序</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
              <span>
                当前位置：<span className='font-medium text-foreground'>{activeCategoryName}</span>
              </span>
              <span>共 {totalFiltered} 个网页{totalFiltered > 0 ? ` · 第 ${safePageNum}/${totalPages} 页` : ''}</span>
            </div>
          </div>

          <div className='overflow-hidden rounded-xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='min-w-52'>标题</TableHead>
                  <TableHead className='min-w-48'>网址</TableHead>
                  <TableHead className='w-28'>分类</TableHead>
                  <TableHead className='min-w-40 w-40'>标签</TableHead>
                  <TableHead className='w-28 text-center'>打开次数</TableHead>
                  <TableHead className='w-44 text-center'>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className='h-48 text-center'>
                      <span className='inline-flex items-center gap-2 text-muted-foreground'>
                        <Loader2 className='size-4 animate-spin' /> 正在加载收藏夹…
                      </span>
                    </TableCell>
                  </TableRow>
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={6} className='h-48 text-center'>
                      <div className='flex flex-col items-center gap-3'>
                        <p className='text-sm text-destructive'>
                          {error instanceof Error ? error.message : '收藏夹加载失败'}
                        </p>
                        <Button variant='outline' size='sm' onClick={() => refetch()}>
                          重试
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <div className='flex flex-col items-center gap-3 py-14 text-center'>
                        <BookmarkIcon className='size-10 text-muted-foreground/50' />
                        {bookmarks.length === 0 ? (
                          <>
                            <p className='text-sm font-medium'>收藏夹还是空的</p>
                            <p className='max-w-md text-xs text-muted-foreground'>
                              点「新增网页」粘贴网址，可自动抓取标题图标，并由 AI 补充分类、标签与中文译名。
                            </p>
                            <div className='mt-1 flex gap-2'>
                              <Button size='sm' onClick={openCreate}>
                                <Plus /> 新增网页
                              </Button>
                            </div>
                          </>
                        ) : (
                          <>
                            <p className='text-sm font-medium'>没有符合筛选条件的网页</p>
                            <Button
                              variant='outline'
                              size='sm'
                              onClick={() => {
                                setCatFilter('all')
                                setKeyword('')
                              }}
                            >
                              清空筛选条件
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((b) => (
                    <TableRow key={b.id} data-bookmark-id={b.id} className={b.pinned ? 'bg-primary/[0.03]' : ''}>
                      <TableCell>
                        <div className='flex items-center gap-2.5'>
                          <SiteIcon favicon={b.favicon} domain={b.domain} title={b.title} size='sm' />
                          <div className='min-w-0'>
                            <div className='flex items-center gap-1.5'>
                              <a
                                href={b.url}
                                target='_blank'
                                rel='noopener noreferrer'
                                onClick={() => handleOpen(b)}
                                title={`${b.title}\n${b.url}`}
                                className='block max-w-56 truncate font-medium hover:text-primary hover:underline'
                              >
                                {b.title}
                              </a>
                              {b.pinned && (
                                <span className='shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary'>
                                  置顶
                                </span>
                              )}
                            </div>
                            {b.translatedTitle ? (
                              <p className='mt-0.5 max-w-56 truncate text-xs text-muted-foreground' title={`中文译名：${b.translatedTitle}`}>
                                {b.translatedTitle}
                              </p>
                            ) : null}
                            {b.description ? (
                              <p className='mt-0.5 max-w-56 truncate text-[11px] text-muted-foreground/90' title={b.description}>
                                {b.description}
                              </p>
                            ) : null}
                            {b.translatedDescription ? (
                              <p className='mt-0.5 max-w-56 truncate text-[11px] text-muted-foreground' title={`备注译名：${b.translatedDescription}`}>
                                {b.translatedDescription}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <a
                          href={b.url}
                          target='_blank'
                          rel='noopener noreferrer'
                          onClick={() => handleOpen(b)}
                          title={b.url}
                          className='block max-w-64 truncate text-xs text-muted-foreground hover:text-primary hover:underline'
                        >
                          {b.url}
                        </a>
                      </TableCell>
                      <TableCell>
                        {b.categoryName && b.categoryId != null ? (
                          <button
                            type='button'
                            onClick={() => {
                              if (b.categoryId != null) setCatFilter(`cat:${b.categoryId}`)
                            }}
                            title={`筛选「${b.categoryName}」分类`}
                          >
                            <Badge variant='outline' className='cursor-pointer font-normal hover:bg-accent'>
                              {b.categoryName}
                            </Badge>
                          </button>
                        ) : (
                          <span className='text-xs text-muted-foreground'>未分类</span>
                        )}
                      </TableCell>
                      <TableCell className='align-middle'>
                        {b.tags.length > 0 ? renderTags(b) : <span className='text-xs text-muted-foreground'>—</span>}
                      </TableCell>
                      <TableCell className='text-center'>
                        <span
                          title={`累计打开 ${b.openCount} 次 · 最近打开：${formatFullTime(b.lastOpenTime)}`}
                        >
                          <span className='block font-medium'>{b.openCount} 次</span>
                          <span className='block text-[11px] text-muted-foreground'>
                            {b.lastOpenTime ? `最近 ${formatShortDate(b.lastOpenTime)}` : '未打开'}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className='text-center'>
                        <div className='inline-flex items-center justify-center gap-0.5'>
                          <Button size='sm' variant='ghost' className='h-8 px-2' asChild>
                            <a
                              href={b.url}
                              target='_blank'
                              rel='noopener noreferrer'
                              onClick={() => handleOpen(b)}
                              title='在新标签页打开'
                              aria-label={`打开 ${b.title}`}
                            >
                              <ExternalLink className='size-3.5' />
                            </a>
                          </Button>
                          <Button
                            size='sm'
                            variant='ghost'
                            className='h-8 px-2'
                            onClick={() => pinMutation.mutate({ id: b.id, pinned: !b.pinned })}
                            title={b.pinned ? '取消置顶' : '置顶常用'}
                            aria-label={b.pinned ? `取消置顶 ${b.title}` : `置顶 ${b.title}`}
                          >
                            <Pin className={`size-3.5 ${b.pinned ? 'fill-current text-primary' : ''}`} />
                          </Button>
                          <Button
                            size='sm'
                            variant='ghost'
                            className='h-8 px-2 text-xs'
                            onClick={() => openEdit(b)}
                            title='编辑'
                            aria-label={`编辑 ${b.title}`}
                          >
                            编辑
                          </Button>
                          <Button
                            size='sm'
                            variant='ghost'
                            className='h-8 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive'
                            onClick={() => setDeletingBookmark(b)}
                            title='删除'
                            aria-label={`删除 ${b.title}`}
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
          {totalFiltered > 0 && (
            <ServerPagination
              total={totalFiltered}
              pageNum={safePageNum}
              pageSize={pageSize}
              onPageChange={setPageNum}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPageNum(1)
              }}
            />
          )}
        </div>
      </div>

      {/* 新增 / 编辑收藏弹窗 */}
      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          if (saveMutation.isPending) return
          if (o) setFormOpen(true)
          else closeForm()
        }}
      >
        <DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle>{editing ? '编辑网页收藏' : '新增网页收藏'}</DialogTitle>
            <DialogDescription>
              粘贴网址后点「自动获取」会同时让 AI 补全分类、标签并翻译外文标题（也可单独点「AI 整理」）。
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-4'>
            <div className='space-y-1.5'>
              <Label htmlFor='bm-url'>网页地址 *</Label>
              <div className='flex gap-2'>
                <Input
                  id='bm-url'
                  value={form.url}
                  onChange={(e) => {
                    clearBlurTimer()
                    formUrlRef.current = e.target.value
                    setForm((p) => ({ ...p, url: e.target.value }))
                  }}
                  onBlur={() => {
                    clearBlurTimer()
                    const raw = form.url.trim()
                    if (raw) {
                      const dup = findDuplicateBookmark(raw, editing?.id)
                      if (dup) {
                        setPreviewHint({
                          ok: false,
                          text: `该网址已收藏为「${dup.title}」，请勿重复添加`,
                        })
                      }
                    }
                    if (!form.title.trim() && raw) {
                      blurTimerRef.current = window.setTimeout(() => {
                        blurTimerRef.current = null
                        void runPreview(true)
                      }, 180)
                    }
                  }}
                  placeholder='https://example.com（不填协议会自动补 https://）'
                />
                <Button
                  type='button'
                  variant='outline'
                  className='shrink-0'
                  disabled={previewLoading || !form.url.trim()}
                  onMouseDown={clearBlurTimer}
                  onClick={() => void runPreview(false)}
                >
                  {previewLoading ? <Loader2 className='animate-spin' /> : <Sparkles />}
                  自动获取
                </Button>
                <Button
                  type='button'
                  variant='outline'
                  className='shrink-0'
                  disabled={previewLoading || !form.url.trim()}
                  onMouseDown={clearBlurTimer}
                  onClick={() => void runAiSuggest(false)}
                  title='AI 自动推荐分类与标签，并把外文标题翻译成中文（AI 整理期间可重复点击重新生成）'
                >
                  {aiLoading ? <Loader2 className='animate-spin' /> : <Sparkles />}
                  {aiLoading ? 'AI 整理中' : 'AI 整理'}
                </Button>
              </div>
              {previewHint && (
                <p className={`text-xs ${previewHint.ok ? 'text-emerald-600' : 'text-amber-600 dark:text-amber-400'}`}>
                  {previewHint.text}
                </p>
              )}
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='bm-title'>原标题</Label>
              <Input
                id='bm-title'
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder='网页原标题，翻译不会覆盖这里'
              />
              {form.translatedTitle && form.translatedTitle !== form.title && (
                <p className='truncate text-xs text-muted-foreground' title={form.translatedTitle}>
                  中文译名：{form.translatedTitle}
                </p>
              )}
            </div>

            <div className='grid gap-4 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label>所属分类</Label>
                <div className='flex gap-1.5'>
                  <Select
                    value={form.categoryId}
                    onValueChange={(v) =>
                      setForm((p) => ({
                        ...p,
                        categoryId: v,
                        newCategoryName: v === '__new__' ? p.newCategoryName : '',
                      }))
                    }
                  >
                    <SelectTrigger className='flex-1' aria-label='所属分类'>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='none'>未分类</SelectItem>
                      {form.categoryId === '__new__' && form.newCategoryName && (
                        <SelectItem value='__new__'>新建分类：{form.newCategoryName}</SelectItem>
                      )}
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type='button'
                    variant='outline'
                    size='icon'
                    title='新建分类'
                    aria-label='表单内新建分类'
                    onClick={() => setCategoryDialog({ mode: 'create', name: '', fromForm: true })}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='bm-tags'>标签</Label>
                <Input
                  id='bm-tags'
                  value={form.tags}
                  onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
                  placeholder='逗号分隔，如：AI, 开发工具'
                />
              </div>
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='bm-favicon'>网站图标地址（可选）</Label>
              <div className='flex items-center gap-2'>
                <SiteIcon favicon={form.favicon} domain={form.url} title={form.title} size='sm' />
                <Input
                  id='bm-favicon'
                  value={form.favicon}
                  onChange={(e) => setForm((p) => ({ ...p, favicon: e.target.value }))}
                  placeholder='留空默认使用网站 /favicon.ico，加载失败自动显示色块图标'
                />
              </div>
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='bm-desc'>备注描述</Label>
              <Textarea
                id='bm-desc'
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder='简单记下这个网站是做什么的、什么场景会用到，方便以后搜索…'
              />
              {form.translatedDescription && form.translatedDescription !== form.description && (
                <p className='text-xs text-muted-foreground' title={form.translatedDescription}>
                  中文译名：{form.translatedDescription}
                </p>
              )}
            </div>

            <div className='flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5'>
              <div>
                <Label htmlFor='bm-pinned' className='text-sm font-medium'>
                  置顶常用
                </Label>
                <p className='text-xs text-muted-foreground'>开启后无论选什么排序都排在最前面</p>
              </div>
              <Switch
                id='bm-pinned'
                checked={form.pinned}
                onCheckedChange={(checked) => setForm((p) => ({ ...p, pinned: checked }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant='outline' onClick={() => closeForm()} disabled={saveMutation.isPending}>
              取消
            </Button>
            <Button onClick={submitForm} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className='animate-spin' />}
              {editing ? '保存修改' : '收藏网页'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 新建 / 重命名分类 */}
      <Dialog
        open={!!categoryDialog}
        onOpenChange={(o) => !o && !categoryMutation.isPending && setCategoryDialog(null)}
      >
        <DialogContent className='sm:max-w-sm'>
          <DialogHeader>
            <DialogTitle>{categoryDialog?.mode === 'rename' ? '重命名分类' : '新建分类'}</DialogTitle>
            <DialogDescription>分类用于左侧目录归类，标签可给网页打多个关键词。</DialogDescription>
          </DialogHeader>
          <Input
            value={categoryDialog?.name ?? ''}
            onChange={(e) =>
              setCategoryDialog((prev) => (prev ? { ...prev, name: e.target.value } : prev))
            }
            placeholder='输入分类名称，如：开发工具、AI 效率、设计参考'
            maxLength={100}
            aria-label='分类名称'
            onKeyDown={(e) => {
              if (e.key === 'Enter' && categoryDialog?.name.trim()) {
                categoryMutation.mutate({
                  mode: categoryDialog.mode,
                  id: categoryDialog.id,
                  name: categoryDialog.name.trim(),
                })
              }
            }}
          />
          <DialogFooter>
            <Button variant='outline' onClick={() => setCategoryDialog(null)}>
              取消
            </Button>
            <Button
              disabled={!categoryDialog?.name.trim() || categoryMutation.isPending}
              onClick={() => {
                if (!categoryDialog) return
                categoryMutation.mutate({
                  mode: categoryDialog.mode,
                  id: categoryDialog.id,
                  name: categoryDialog.name.trim(),
                })
              }}
            >
              {categoryMutation.isPending && <Loader2 className='animate-spin' />}
              确定
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除分类确认（网页移入未分类，不删除） */}
      <AlertDialog
        open={!!deletingCategory}
        onOpenChange={(o) => !o && setDeletingCategory(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除分类「{deletingCategory?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              该分类下的 {deletingCategory ? counts.perCat.get(deletingCategory.id) ?? 0 : 0}{' '}
              个网页不会被删除，会自动移入「未分类」。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                if (deletingCategory) deleteCategoryMutation.mutate(deletingCategory.id)
              }}
            >
              {deleteCategoryMutation.isPending ? '删除中…' : '删除分类并保留网页'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 删除收藏确认 */}
      <AlertDialog
        open={!!deletingBookmark}
        onOpenChange={(o) => !o && setDeletingBookmark(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条网页收藏？</AlertDialogTitle>
            <AlertDialogDescription>
              将移除「{deletingBookmark?.title}」（{deletingBookmark?.url}），此操作不影响原网站。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className='bg-destructive text-white hover:bg-destructive/90'
              onClick={(e) => {
                e.preventDefault()
                if (deletingBookmark) deleteBookmarkMutation.mutate(deletingBookmark.id)
              }}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
