import { useEffect, useState } from 'react'
import { listDictData, type DictData } from '../api/system'

/**
 * 字典公共工具：按 dictType 拉取字典数据（数组 + value→label 映射）。
 * - 会话级缓存：多页面共享同一份，避免重复请求；字典改动后刷新页面生效
 * - 拉取失败静默回退空对象（页面应保留自己的内置兜底映射）
 *
 * 用法：
 *   const { data, text } = useDicts('prompt_type', 'prompt_source')
 *   text.prompt_type?.[value]   // value→label
 *   data.prompt_source          // 数组（渲染下拉 options）
 */
const cache = new Map<string, DictData[]>()
const inflight = new Map<string, Promise<DictData[]>>()

async function fetchDict(type: string): Promise<DictData[]> {
  const hit = cache.get(type)
  if (hit) return hit
  let p = inflight.get(type)
  if (!p) {
    p = listDictData(type)
      .then((rows) => {
        cache.set(type, rows ?? [])
        return rows ?? []
      })
      .catch(() => [] as DictData[])
      .finally(() => inflight.delete(type))
    inflight.set(type, p)
  }
  return p
}

/** 字典改动后调用（如增删字典数据），清缓存让下次挂载重新拉取 */
export function clearDictCache(type?: string) {
  if (type) cache.delete(type)
  else cache.clear()
}

export function useDicts(...types: string[]): {
  data: Record<string, DictData[]>
  text: Record<string, Record<string, string>>
} {
  const [data, setData] = useState<Record<string, DictData[]>>(() => {
    const init: Record<string, DictData[]> = {}
    for (const t of types) if (cache.has(t)) init[t] = cache.get(t)!
    return init
  })

  const key = types.join(',')
  useEffect(() => {
    let alive = true
    Promise.all(types.map((t) => fetchDict(t))).then((lists) => {
      if (!alive) return
      const next: Record<string, DictData[]> = {}
      types.forEach((t, i) => {
        next[t] = lists[i]
      })
      setData(next)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const text: Record<string, Record<string, string>> = {}
  for (const [t, rows] of Object.entries(data)) {
    text[t] = Object.fromEntries(rows.map((d) => [d.dictValue, d.dictLabel]))
  }
  return { data, text }
}
