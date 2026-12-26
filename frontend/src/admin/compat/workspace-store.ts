import { create } from 'zustand'

/** 工作台侧栏可打开的三个轻量工具 */
export type WorkspaceTool = 'kb' | 'prompt' | 'dev'

interface WorkspaceState {
  workspace: {
    /** 清空上下文信号(递增,聊天页监听变化后清空消息) */
    clearSignal: number
    /** 输入框草稿(工作台内共享,便于抽屉插入提示词) */
    draft: string
    /** 聚焦信号:插入内容后让输入框获得焦点 */
    focusSignal: number
    /** 当前选择的空间(空则使用第一个可用空间) */
    spaceId: number | undefined
    activeTool: WorkspaceTool | null
    clearContext: () => void
    setDraft: (draft: string) => void
    seedComposer: (text: string) => void
    setSpaceId: (spaceId: number) => void
    openTool: (tool: WorkspaceTool) => void
    closeTool: () => void
  }
}

/**
 * 工作台跨组件状态:侧栏触发清空/工具抽屉,聊天页消费。
 * 会话本身不持久化,刷新或清空上下文即丢弃。
 */
export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  workspace: {
    clearSignal: 0,
    draft: '',
    focusSignal: 0,
    spaceId: undefined,
    activeTool: null,
    clearContext: () =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          clearSignal: state.workspace.clearSignal + 1,
          draft: '',
          focusSignal: state.workspace.focusSignal + 1,
        },
      })),
    setDraft: (draft) =>
      set((state) => ({ workspace: { ...state.workspace, draft } })),
    seedComposer: (text) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          draft: state.workspace.draft.trim()
            ? `${state.workspace.draft.trimEnd()}\n\n${text}`
            : text,
          focusSignal: state.workspace.focusSignal + 1,
        },
      })),
    setSpaceId: (spaceId) =>
      set((state) => ({ workspace: { ...state.workspace, spaceId } })),
    openTool: (activeTool) =>
      set((state) => ({ workspace: { ...state.workspace, activeTool } })),
    closeTool: () =>
      set((state) => ({ workspace: { ...state.workspace, activeTool: null } })),
  },
}))
