import { create } from 'zustand'

/** 后端 GET /getInfo 返回的登录用户信息（对齐 personal-work auth-store） */
export interface LoginUser {
  userId: number
  username: string
  nickname: string
  loginIp?: string
  loginTime?: string
}

interface AuthState {
  auth: {
    user: LoginUser | null
    setUser: (user: LoginUser | null) => void
    permissions: string[]
    setPermissions: (permissions: string[]) => void
    token: string
    setToken: (token: string) => void
    resetToken: () => void
    reset: () => void
  }
}

const TOKEN_KEY = 'wb_admin_token'

function readToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

function writeToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 忽略存储异常 */
  }
}

/** workbench 版 auth-store：token 存 localStorage（wb_admin_token），语义与 friend 一致 */
export const useAuthStore = create<AuthState>()((set) => ({
  auth: {
    user: null,
    setUser: (user) => set((state) => ({ ...state, auth: { ...state.auth, user } })),
    permissions: [],
    setPermissions: (permissions) =>
      set((state) => ({ ...state, auth: { ...state.auth, permissions } })),
    token: readToken(),
    setToken: (token) =>
      set((state) => {
        writeToken(token)
        return { ...state, auth: { ...state.auth, token } }
      }),
    resetToken: () =>
      set((state) => {
        writeToken('')
        return { ...state, auth: { ...state.auth, token: '' } }
      }),
    reset: () =>
      set((state) => {
        writeToken('')
        return {
          ...state,
          auth: { ...state.auth, user: null, permissions: [], token: '' },
        }
      }),
  },
}))
