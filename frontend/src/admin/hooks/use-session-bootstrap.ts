import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getUnreadReminderCount, listReminders } from '@/admin/pw-api/task'
import { getUnreadModelReleases } from '@/admin/pw-api/model-watch'
import { getInfo } from '@/admin/pw-api/auth'
import { useAuthStore } from '@/admin/compat/auth-store'
import { useNoticeStore } from '@/admin/stores/notice-store'

/** 每个 token 只注水一次(防止 StrictMode 双执行/组件重挂载导致重复计数) */
const hydratedTokens = new Set<string>()

/**
 * 会话恢复:整页刷新后 token 仍在 cookie,但用户信息只在内存,
 * 这里用 /getInfo 补齐(登录成功时已写入,故不重复请求)。
 * 同时注水服务端未读任务提醒进 notice-store(与 WS 推送按 sourceId 去重)。
 */
export function useSessionBootstrap() {
  const token = useAuthStore((s) => s.auth.token)
  const user = useAuthStore((s) => s.auth.user)

  const { data } = useQuery({
    queryKey: ['getInfo', token],
    queryFn: getInfo,
    enabled: !!token && !user,
    staleTime: Infinity,
    retry: false,
  })

  useEffect(() => {
    if (!data) return
    const auth = useAuthStore.getState().auth
    auth.setUser(data.user)
    auth.setPermissions(data.permissions ?? [])
  }, [data])

  // 站内提醒注水:未读任务提醒进铃铛列表;失败静默,刷新后重试
  useEffect(() => {
    if (!token || hydratedTokens.has(token)) return
    hydratedTokens.add(token)
    void (async () => {
      try {
        const { rows } = await listReminders({
          pageNum: 1,
          pageSize: 20,
          readFlag: '0',
        })
        const { notice } = useNoticeStore.getState()
        notice.hydrate(
          rows.map((reminder) => ({
            type: 'notice' as const,
            title: reminder.title || '待办提醒',
            noticeType: '1' as const,
            content: reminder.content ?? '',
            time: reminder.createTime ?? new Date().toISOString(),
            sourceId: reminder.id,
          }))
        )
        // 以服务端未读总数校准(注水仅取第一页,20 条之外的也计入红点)
        const unread = await getUnreadReminderCount()
        if (unread > 0) {
          useNoticeStore.getState().notice.addUnread(unread)
        }
      } catch {
        // 提醒接口失败不阻断会话恢复
      }
      // 模型上新未读注水（放在同一 hydratedTokens 保护块内，防止 StrictMode 重复累加红点）
      try {
        const modelUnread = await getUnreadModelReleases()
        const { notice } = useNoticeStore.getState()
        notice.hydrate(
          modelUnread.rows.map((r) => ({
            type: 'notice' as const,
            title: `${r.providerName} 发布新模型：${r.displayName}`,
            noticeType: '1' as const,
            content: `模型 ID：${r.modelKey}${r.abilitySummary ? ` · ${r.abilitySummary}` : ''}，点击一键加入模型库`,
            time: r.firstSeenAt ?? new Date().toISOString(),
            sourceId: `model-release-${r.id}`,
            link: '/admin/models/library?releases=1',
          }))
        )
        if (modelUnread.count > 0) {
          notice.addUnread(modelUnread.count)
        }
      } catch {
        // 模型上新未读接口失败不影响原有提醒与会话恢复
      }
    })()
  }, [token])
}
