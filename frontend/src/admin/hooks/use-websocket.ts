import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getAdminToken } from '@/admin/api/client'
import { useNoticeStore, type WsNoticeMessage } from '@/admin/stores/notice-store'

const HEARTBEAT_MS = 30_000
const RECONNECT_MS = 5_000
const MAX_RETRIES = 5

/**
 * 站内信 WebSocket（对齐 personal-work use-websocket）：
 * 登录后连接 /websocket/message（vite proxy 转发后端，ws 协议），
 * 心跳 ping/pong 保活，断线自动重连，公告推送进 notice-store 并弹 toast。
 */
export function useWebSocket() {
  const queryClient = useQueryClient()
  useEffect(() => {
    const token = getAdminToken()
    if (!token) return

    let ws: WebSocket | null = null
    let heartbeat: ReturnType<typeof setInterval> | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let retries = 0
    let closedByUs = false

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(
        `${protocol}://${window.location.host}/websocket/message?Authorization=${encodeURIComponent(token)}`
      )

      ws.onopen = () => {
        retries = 0
        heartbeat = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send('ping')
        }, HEARTBEAT_MS)
      }

      ws.onmessage = (event) => {
        const raw = String(event.data ?? '')
        if (raw === 'pong') return
        try {
          const data = JSON.parse(raw)
          if (data?.type === 'welcome') {
            useNoticeStore.getState().notice.setOnline(data.online ?? 0)
          } else if (data?.type === 'notice') {
            const msg = data as WsNoticeMessage
            useNoticeStore.getState().notice.push(msg)
            // 同步刷新通知公告列表缓存：若用户正停留在通知公告页，无需手动刷新即可看到新推送
            void queryClient.invalidateQueries({ queryKey: ['notices'] })
            // GitHub 作者更新推送时同步刷新仓库列表（最新 commit/release/stars 已落库）
            if (data.bizType === 'github-watch') {
              void queryClient.invalidateQueries({ queryKey: ['githubRepos'] })
            }
            // 上游数据源同步推送时刷新看板同步状态（提示条/弹窗）
            if (data.bizType === 'stock-datasource') {
              void queryClient.invalidateQueries({ queryKey: ['stockDatasourceSync'] })
            }
            toast.info(msg.title || '收到新的站内信', {
              description: msg.noticeType === '2' ? '【公告】' : '【通知】',
            })
          }
        } catch {
          // 非 JSON 消息忽略
        }
      }

      ws.onclose = () => {
        if (heartbeat) clearInterval(heartbeat)
        heartbeat = null
        if (closedByUs) return
        if (retries < MAX_RETRIES) {
          retries += 1
          reconnectTimer = setTimeout(connect, RECONNECT_MS * retries)
        }
      }

      ws.onerror = () => ws?.close()
    }

    connect()

    return () => {
      closedByUs = true
      if (heartbeat) clearInterval(heartbeat)
      if (reconnectTimer) clearTimeout(reconnectTimer)
      ws?.close()
      useNoticeStore.getState().notice.setOnline(0)
    }
  }, [queryClient])
}
