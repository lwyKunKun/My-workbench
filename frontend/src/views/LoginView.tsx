import { useState } from 'react';
import { api, tokenStore, type AuthUser } from '../services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * 登录 / 注册一页。首个注册的用户自动成为 admin（界面上有提示）。
 * 按钮与输入走 shadcn，外层仍用 login-* 布局 class。
 */
export default function LoginView({ onAuthed }: { onAuthed: (u: AuthUser) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!username.trim() || !password) {
      setError('用户名和密码都要填');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = mode === 'login'
        ? await api.login(username.trim(), password)
        : await api.register(username.trim(), password, displayName.trim() || undefined);
      tokenStore.set(r.token);
      onAuthed(r.user);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">📋 工作台</div>
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant={mode === 'login' ? 'secondary' : 'outline'}
            className={cn('flex-1', mode === 'login' && 'ring-1 ring-ring/40')}
            onClick={() => setMode('login')}
          >
            登录
          </Button>
          <Button
            type="button"
            variant={mode === 'register' ? 'secondary' : 'outline'}
            className={cn('flex-1', mode === 'register' && 'ring-1 ring-ring/40')}
            onClick={() => setMode('register')}
          >
            注册
          </Button>
        </div>
        <Input
          placeholder="用户名（字母/数字/_/-）"
          value={username}
          autoComplete="username"
          onChange={(e) => setUsername(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        {mode === 'register' && (
          <Input
            placeholder="昵称（可空）"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        )}
        <Input
          type="password"
          placeholder="密码（至少 6 位）"
          value={password}
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        {error && <div className="login-error">{error}</div>}
        <Button type="button" className="w-full" onClick={submit} disabled={busy}>
          {busy ? '处理中…' : mode === 'login' ? '登录' : '注册并进入'}
        </Button>
        {mode === 'register' && (
          <div className="login-hint">首个注册的账号自动成为管理员</div>
        )}
      </div>
    </div>
  );
}
