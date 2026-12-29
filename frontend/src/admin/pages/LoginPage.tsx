import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { ClickCaptcha } from '@/admin/components/captcha/click-captcha'
import { adminGetInfo, adminLogin, getAdminToken, setAdminToken } from '@/admin/api/client'
import { useAuthStore } from '@/admin/compat/auth-store'
import '../styles/admin.css'

/** 管理后台登录 —— 视觉对齐 personal-work sign-in 卡片；文字点选验证码。 */
export default function AdminLoginPage() {
  const nav = useNavigate()
  const [checking, setChecking] = useState(true)
  const [username, setUsername] = useState('leiwanyue')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [captchaId, setCaptchaId] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  // token 缓存：已有有效 token 直接进后台，免去重复点验证码
  useEffect(() => {
    const token = getAdminToken()
    if (!token) {
      setChecking(false)
      return
    }
    adminGetInfo()
      .then(() => nav('/admin/dashboard', { replace: true }))
      .catch(() => {
        setAdminToken(null)
        setChecking(false)
      })
  }, [nav])

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (!captchaId || !captchaCode) {
      setErr('请完成验证码点击')
      return
    }
    setBusy(true)
    setErr('')
    try {
      const { token } = await adminLogin(username.trim(), password, captchaId, captchaCode)
      setAdminToken(token)
      // 同步 friend auth-store，供 ⌘K/铃铛/知识问答展示昵称
      useAuthStore.getState().auth.setToken(token)
      try {
        const info = await adminGetInfo()
        useAuthStore.getState().auth.setUser({
          userId: info.user.userId,
          username: info.user.username,
          nickname: info.user.nickname,
        })
        useAuthStore.getState().auth.setPermissions(info.permissions ?? [])
      } catch {
        // 用户信息拉取失败不阻断进入后台
      }
      nav('/admin/dashboard', { replace: true })
    } catch (ex) {
      setErr(String(ex instanceof Error ? ex.message : ex))
      // 验证码一次性使用，失败即刷新
      setRefreshSignal((s) => s + 1)
      setCaptchaId('')
      setCaptchaCode('')
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return (
      <div className="admin-root flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        正在检查登录状态…
      </div>
    )
  }

  return (
    <div className="admin-root relative flex h-svh max-h-svh items-center justify-center overflow-hidden p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(1200px 600px at 20% -10%, #f3ebe3 0%, transparent 55%), radial-gradient(900px 500px at 90% 110%, #e8eef6 0%, transparent 50%), #f4f4f5',
        }}
      />
      {/* 紧凑卡片：外层 h-svh + overflow-hidden 锁死页面滚动 */}
      <div className="relative w-full max-w-[380px] rounded-[24px] bg-[#FFFEFC] px-6 py-5 shadow-[0_26px_64px_-16px_rgba(107,84,61,0.16)]">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-zinc-900 text-[11px] font-bold text-white">
            W
          </span>
          <span className="text-sm font-bold text-[#1F1D1A]">工作台</span>
        </div>
        <div className="flex flex-col gap-0.5 pt-2.5 pb-2.5">
          <h2 className="text-[20px] leading-7 font-bold text-[#1F1D1A]">登录</h2>
          <p className="text-xs leading-4 text-[#6D665E]">支持用户名或手机号登录</p>
        </div>
        <form className="flex flex-col gap-2" onSubmit={submit}>
          <div className="space-y-1">
            <Label htmlFor="username" className="text-xs text-[#1F1D1A]">
              用户名 / 手机号
            </Label>
            <Input
              id="username"
              className="h-9 rounded-xl border-[#E8E4DF] bg-white"
              placeholder="用户名或 11 位手机号"
              value={username}
              autoComplete="username"
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password" className="text-xs text-[#1F1D1A]">
              密码
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPwd ? 'text' : 'password'}
                className="h-9 rounded-xl border-[#E8E4DF] bg-white pe-9"
                value={password}
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
                className="absolute end-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-[#6D665E] hover:text-[#1F1D1A]"
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-[#1F1D1A]">验证码</Label>
            <ClickCaptcha
              refreshSignal={refreshSignal}
              onChange={(result) => {
                setCaptchaId(result?.captchaId ?? '')
                setCaptchaCode(result?.trackJson ?? '')
              }}
            />
          </div>
          {err && <p className="text-xs text-destructive">{err}</p>}
          <Button
            type="submit"
            className="mt-0.5 h-9 w-full rounded-xl bg-[#1F1D1A] text-white hover:bg-[#1F1D1A]/90"
            disabled={busy || !captchaCode}
          >
            {busy ? '登录中…' : '登录'}
          </Button>
        </form>
        <button
          type="button"
          className="mt-2 w-full text-center text-[11px] text-[#6D665E] underline"
          onClick={() => {
            location.href = '/'
          }}
        >
          ← 返回场景工作台
        </button>
      </div>
    </div>
  )
}
