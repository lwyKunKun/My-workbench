import { create } from 'zustand'

/** WebSocket 推送的站内信消息（对齐 personal-work WsNoticeMessage） */
export type WsNoticeMessage = {
  type: 'notice'
  title: string
  noticeType: string
  content: string
  time: string
  sourceId?: string | number
  /** 可选点击跳转地址（如模型上新提醒跳 /admin/models/library?releases=1），缺省跳通知公告页 */
  link?: string
}

export type NoticeItem = WsNoticeMessage & { id: number }

interface NoticeState {
  notice: {
    /** 本次会话内收到的站内信推送（最多保留 50 条） */
    items: NoticeItem[]
    unread: number
    /** WebSocket 在线连接数（welcome 消息携带） */
    online: number
    push: (msg: WsNoticeMessage) => void
    /** 启动注水：合并服务端未读提醒（按 sourceId 去重，不改变 unread 计数） */
    hydrate: (msgs: WsNoticeMessage[]) => void
    /** 用服务端未读数叠加校准 unread */
    addUnread: (count: number) => void
    setOnline: (online: number) => void
    markAllRead: () => void
    clear: () => void
  }
}

let seq = 0

export const useNoticeStore = create<NoticeState>()((set) => ({
  notice: {
    items: [],
    unread: 0,
    online: 0,
    push: (msg) =>
      set((state) => {
        // 携带 sourceId 的推送已存在时忽略，避免重复
        if (
          msg.sourceId != null &&
          state.notice.items.some((item) => item.sourceId === msg.sourceId)
        ) {
          return state
        }
        return {
          notice: {
            ...state.notice,
            items: [{ ...msg, id: ++seq }, ...state.notice.items].slice(0, 50),
            unread: state.notice.unread + 1,
          },
        }
      }),
    hydrate: (msgs) =>
      set((state) => {
        const existing = new Set(
          state.notice.items
            .map((item) => item.sourceId)
            .filter((v) => v != null)
        )
        const additions = msgs
          .filter((m) => m.sourceId == null || !existing.has(m.sourceId))
          .map((m) => ({ ...m, id: ++seq }))
        if (additions.length === 0) return state
        // 服务端按 id 倒序返回，反转后前置保持新→旧
        return {
          notice: {
            ...state.notice,
            items: [...additions.reverse(), ...state.notice.items].slice(0, 50),
          },
        }
      }),
    addUnread: (count) =>
      set((state) => ({
        notice: { ...state.notice, unread: state.notice.unread + count },
      })),
    setOnline: (online) => set((state) => ({ notice: { ...state.notice, online } })),
    markAllRead: () => set((state) => ({ notice: { ...state.notice, unread: 0 } })),
    clear: () => set((state) => ({ notice: { ...state.notice, items: [], unread: 0 } })),
  },
}))
