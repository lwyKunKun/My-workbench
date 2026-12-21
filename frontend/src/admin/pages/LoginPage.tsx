import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminLogin, setAdminToken } from '../api/client';

/** 后台登录页（Sa-Token）。 */
export default function AdminLoginPage() {
  const nav = useNavigate();
  // 库里管理员是 leiwanyue，没有单独的 admin 用户
  const [username, setUsername] = useState('leiwanyue');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setErr('');
    try {
      const { token } = await adminLogin(username.trim(), password);
      setAdminToken(token);
      nav('/admin', { replace: true });
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-background text-foreground p-6">
      <div className="w-full max-w-sm rounded-[1.5rem_2rem_1.25rem_1.75rem] border border-border bg-card p-6 shadow-md flex flex-col gap-3">
        <h1 className="text-lg font-[Georgia,serif] text-center">工作台 · 管理后台</h1>
        <p className="text-xs text-muted-foreground text-center">
          使用场景管理员账号登录
        </p>
        <Input
          placeholder="用户名"
          value={username}
          autoComplete="username"
          onChange={(e) => setUsername(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <Input
          type="password"
          placeholder="密码"
          value={password}
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        {err && <p className="text-xs text-destructive">{err}</p>}
        <Button className="w-full" disabled={busy} onClick={submit}>
          {busy ? '登录中…' : '登录'}
        </Button>
        <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
          当前可用：用户名 <b>leiwanyue</b>，密码 <b>admin123</b>
        </p>
        <button
          type="button"
          className="text-xs text-muted-foreground underline"
          onClick={() => { location.href = '/'; }}
        >
          ← 返回场景工作台
        </button>
      </div>
    </div>
  );
}
