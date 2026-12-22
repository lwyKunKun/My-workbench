import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import { Label } from '@/admin/components/ui/label'
import { ClickCaptcha } from '@/admin/components/captcha/click-captcha'
import { adminLogin, setAdminToken } from '@/admin/api/client'
import '../styles/admin.css'

/** 管理后台登录 —— 视觉对齐 personal-work sign-in 卡片；文字点选验证码。 */
export default function AdminLoginPage() {
  const nav = useNavigate()
  const [username, setUsername] = useState('leiwanyue')
  const [password, setPassword] = useState('')
  const [captchaId, setCaptchaId] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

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
      nav('/admin', { replace: true })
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

  return (
    <div className="admin-root relative flex min-h-svh items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(1200px 600px at 20% -10%, #f3ebe3 0%, transparent 55%), radial-gradient(900px 500px at 90% 110%, #e8eef6 0%, transparent 50%), #f4f4f5',
        }}
      />
      <div className="relative w-full max-w-[444px] rounded-[28px] bg-[#FFFEFC] p-10 shadow-[0_26px_64px_-16px_rgba(107,84,61,0.16)]">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">
            W
          </span>
          <span className="text-sm font-bold text-[#1F1D1A]">工作台</span>
        </div>
        <div className="flex flex-col gap-1.5 pt-[22px] pb-[26px]">
          <h2 className="text-[28px] leading-[38px] font-bold text-[#1F1D1A]">登录</h2>
          <p className="text-[13px] leading-5 text-[#6D665E]">支持用户名或手机号登录</p>
        </div>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="username" className="text-[#1F1D1A]">
              用户名 / 手机号
            </Label>
            <Input
              id="username"
              className="h-11 rounded-xl border-[#E8E4DF] bg-white"
              placeholder="用户名或 11 位手机号"
              value={username}
              autoComplete="username"
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password" className="text-[#1F1D1A]">
              密码
            </Label>
            <Input
              id="password"
              type="password"
              className="h-11 rounded-xl border-[#E8E4DF] bg-white"
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-[#1F1D1A]">验证码</Label>
            <ClickCaptcha
              refreshSignal={refreshSignal}
              onChange={(result) => {
                setCaptchaId(result?.captchaId ?? '')
                setCaptchaCode(result?.trackJson ?? '')
              }}
            />
          </div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button
            type="submit"
            className="mt-2 h-11 w-full rounded-xl bg-[#1F1D1A] text-white hover:bg-[#1F1D1A]/90"
            disabled={busy || !captchaCode}
          >
            {busy ? '登录中…' : '登录'}
          </Button>
        </form>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#6D665E]">
          示例：用户名 <b>leiwanyue</b> / 密码 <b>871298</b>；也可使用已绑定手机号登录
        </p>
        <button
          type="button"
          className="mt-3 w-full text-center text-xs text-[#6D665E] underline"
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
