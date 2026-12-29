import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// 部分调试/转发环境会读该符号；未定义时会刷 ReferenceError
;(globalThis as unknown as { __SERVER_FORWARD_CONSOLE__?: unknown }).__SERVER_FORWARD_CONSOLE__ ??=
  function () {};

const root = document.getElementById('root')!;

async function boot() {
  // 场景 OS 工作台（总览 / 场景卡）已下线：非 /admin 路径一律进管理后台
  if (!location.pathname.startsWith('/admin')) {
    const target = '/admin' + location.search + location.hash;
    location.replace(target || '/admin');
    return;
  }

  await import('./admin/styles/admin.css');
  const { default: AdminApp } = await import('./admin/AdminApp');
  createRoot(root).render(
    <StrictMode>
      <AdminApp />
    </StrictMode>,
  );
}

boot();
