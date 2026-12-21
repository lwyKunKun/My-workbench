import { create } from 'zustand'

/** WebSocket 推送的站内信消息（对齐 personal-work WsNoticeMessage） */
export type WsNoticeMessage = {
  type: 'notice'
  title: string
  noticeType: string
  content: string
  time: string
  sourceId?: string | number
}

type NoticeItem = WsNoticeMessage & { id: number }

interface NoticeState {
  notice: {
    /** 本次会话内收到的站内信推送（最多保留 50 条） */
    items: NoticeItem[]
    unread: number
    /** WebSocket 在线连接数（welcome 消息携带） */
    online: number
    push: (msg: WsNoticeMessage) => void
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
    setOnline: (online) => set((state) => ({ notice: { ...state.notice, online } })),
    markAllRead: () => set((state) => ({ notice: { ...state.notice, unread: 0 } })),
    clear: () => set((state) => ({ notice: { ...state.notice, items: [], unread: 0 } })),
  },
}))
