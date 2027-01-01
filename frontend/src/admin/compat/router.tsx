/**
 * TanStack Router → react-router-dom 兼容层。
 * 移植的 friend 组件继续使用 friend 的导航 API：
 * - <Link to params search replace className target>（跨壳跳 `/` 用整页 <a>）
 * - useNavigate({ to, search, params, replace })（也支持字符串与数字 delta）
 * - useSearch()：URL 查询参数对象（数字/布尔自动转换，模拟 zod coerce）
 * - useLocation / useParams / useRouter / Outlet
 */
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'
import {
  Link as ReactRouterLink,
  useLocation as useRrLocation,
  useNavigate as useRrNavigate,
  useParams as useRrParams,
  useSearchParams,
} from 'react-router-dom'

export { Outlet } from 'react-router-dom'

/** friend 路径 → 本应用真实路径映射（工作台在根路径，管理后台在 /admin） */
const PATH_MAP: Record<string, string> = {
  '/': '/',
  '/dashboard': '/admin/dashboard',
  '/settings': '/settings',
  '/today': '/today',
  '/tasks': '/tasks',
  '/task': '/admin/task/list',
  '/flash': '/notes/flash',
  '/notes': '/notes',
  '/mindmaps': '/mindmaps',
  '/mindmap': '/admin/mind/mindmap',
  '/mindmap/editor': '/admin/mind/mindmap/editor',
  '/knowledge-graph': '/admin/mind/graph',
  '/knowledge-graph/plan': '/admin/mind/plan',
  '/repos': '/repos',
  '/vault': '/admin/security/vault',
  '/life/property-fees': '/property-fees',
  '/life/reading': '/reading',
  '/github': '/admin/github/repo',
  '/models': '/admin/models/library',
  '/models/library': '/admin/models/library',
  '/models/features': '/admin/models/features',
  '/models/skills': '/admin/models/skills',
  '/system/log/operlog': '/admin/monitor/log/operlog',
  '/monitor/operlog': '/admin/monitor/log/operlog',
  '/system/log/logininfor': '/admin/monitor/log/logininfor',
  '/monitor/logininfor': '/admin/monitor/log/logininfor',
  '/monitor/jobLog': '/admin/monitor/jobLog',
  '/dict/manage': '/admin/system/dict',
  '/kb/chat': '/',
  '/kb/space': '/admin/kb/space',
  '/kb/document': '/admin/kb/document',
  '/prompt/info': '/admin/prompt/info',
  '/prompt/category': '/admin/prompt/category',
  '/dev/template': '/admin/dev/template',
  '/dev/resource': '/admin/dev/resource',
}

/** 解析 friend 路径到本应用真实路径；未命中映射时原样放行（工作台即根路径） */
export function resolvePath(to: string): string {
  if (PATH_MAP[to] != null) return PATH_MAP[to]
  return to
}

type SearchValue = string | number | boolean | undefined | null
type SearchRecord = Record<string, SearchValue>
type SearchInput = SearchRecord | ((prev: SearchRecord) => SearchRecord)

/** 解析 URL 查询串：纯数字→number，true/false→boolean，其余字符串 */
export function parseSearch(search: string): SearchRecord {
  const out: SearchRecord = {}
  const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  sp.forEach((value, key) => {
    if (value === 'true') out[key] = true
    else if (value === 'false') out[key] = false
    else if (value !== '' && /^-?\d+(\.\d+)?$/.test(value)) out[key] = Number(value)
    else out[key] = value
  })
  return out
}

function serializeSearch(next: SearchRecord): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(next)) {
    if (v == null || v === false || v === '') continue
    sp.set(k, v === true ? 'true' : String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

/** 用 params 插值 friend 风格 `$id` 占位 */
function interpolate(to: string, params?: Record<string, unknown>): string {
  if (!params) return to
  return to.replace(/\$(\w+)/g, (raw, key: string) => {
    const v = params[key]
    return v == null ? raw : String(v)
  })
}

export type ToOptions = {
  to?: string
  search?: SearchInput
  params?: Record<string, unknown>
  replace?: boolean
}

export function useNavigate() {
  const navigate = useRrNavigate()
  const location = useRrLocation()
  return (opts: ToOptions | string | number) => {
    if (typeof opts === 'number') {
      navigate(opts)
      return
    }
    const rawTo = typeof opts === 'string' ? opts : opts.to ?? location.pathname
    const interpolated = interpolate(
      rawTo,
      typeof opts === 'object' ? opts.params : undefined
    )
    const qIdx = interpolated.indexOf('?')
    const inlineQuery = qIdx >= 0 ? interpolated.slice(qIdx + 1) : ''
    const target = resolvePath(qIdx >= 0 ? interpolated.slice(0, qIdx) : interpolated)
    let searchStr = inlineQuery ? `?${inlineQuery}` : ''
    if (typeof opts === 'object' && opts.search != null) {
      const next =
        typeof opts.search === 'function'
          ? opts.search(parseSearch(location.search))
          : opts.search
      searchStr = serializeSearch(next)
    }
    navigate(
      { pathname: target, search: searchStr },
      { replace: typeof opts === 'object' && !!opts.replace }
    )
  }
}

type LinkOwnProps = AnchorHTMLAttributes<HTMLAnchorElement> & ToOptions & {
  children?: ReactNode
  className?: string
  activeProps?: Record<string, string>
  inactiveProps?: Record<string, string>
  activeOptions?: { exact?: boolean }
}

/** friend Link：/admin 内走 react-router Link，跨壳 `/` 用整页 <a> */
export const Link = forwardRef<HTMLAnchorElement, LinkOwnProps>(
  function Link(props, ref) {
    const {
      to = '',
      search,
      params,
      replace,
      activeProps: _activeProps,
      inactiveProps: _inactiveProps,
      activeOptions: _activeOptions,
      ...rest
    } = props
    const location = useRrLocation()
    const navigate = useNavigate()
    const interpolated = interpolate(to, params)
    const qIdx = interpolated.indexOf('?')
    const inlineQuery = qIdx >= 0 ? interpolated.slice(qIdx + 1) : ''
    const target = resolvePath(qIdx >= 0 ? interpolated.slice(0, qIdx) : interpolated)
    let searchStr: string | undefined
    if (search != null) {
      const next =
        typeof search === 'function' ? search(parseSearch(location.search)) : search
      searchStr = serializeSearch(next)
    } else if (inlineQuery) {
      searchStr = `?${inlineQuery}`
    }
    const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
      // 保留用户修饰键的原生行为（新标签页等）
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      if (rest.target) return
      rest.onClick?.(e)
      if (e.defaultPrevented) return
      e.preventDefault()
      navigate({
        to: target,
        search: search != null ? search : (inlineQuery ? parseSearch(inlineQuery) : undefined),
        replace,
      })
    }
    return (
      <ReactRouterLink
        ref={ref}
        {...rest}
        to={searchStr ? `${target}${searchStr}` : target}
        replace={replace}
        className={rest.className}
        onClick={handleClick}
      >
        {props.children}
      </ReactRouterLink>
    )
  }
)

export function useSearch(_opts?: { strict?: boolean }): SearchRecord {
  const location = useRrLocation()
  return parseSearch(location.search)
}

export function useLocation() {
  const location = useRrLocation()
  return {
    pathname: location.pathname,
    search: location.search,
    href: location.pathname + location.search,
  }
}

export function useParams<T extends Record<string, string | undefined>>() {
  return useRrParams<T>()
}

export function useRouter() {
  const navigate = useNavigate()
  return {
    navigate,
    history: { back: () => window.history.back(), go: (d: number) => window.history.go(d) },
  }
}

/** 供路由 wrapper 读取查询参数（数字/布尔自动转换） */
export function useQueryState(): SearchRecord {
  const [sp] = useSearchParams()
  const out: SearchRecord = {}
  sp.forEach((value, key) => {
    if (value === 'true') out[key] = true
    else if (value === 'false') out[key] = false
    else if (value !== '' && /^-?\d+$/.test(value)) out[key] = Number(value)
    else out[key] = value
  })
  return out
}

/** 以 friend 语义更新查询参数（undefined/null 删除） */
export function useSetQueryState() {
  const [sp, setSp] = useSearchParams()
  return (next: SearchRecord, replace = false) => {
    const copy = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(next)) {
      if (v == null || v === '' || v === false) copy.delete(k)
      else copy.set(k, v === true ? 'true' : String(v))
    }
    setSp(copy, { replace })
  }
}
