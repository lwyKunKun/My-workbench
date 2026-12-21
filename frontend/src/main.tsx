import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// 部分调试/转发环境会读该符号；未定义时会刷 ReferenceError
;(globalThis as unknown as { __SERVER_FORWARD_CONSOLE__?: unknown }).__SERVER_FORWARD_CONSOLE__ ??=
  function () {};

const root = document.getElementById('root')!;

async function boot() {
  if (location.pathname.startsWith('/admin')) {
    // 管理后台：只加载 admin 主题，避免场景 Nature Distilled 的 body/h1 规则盖掉侧栏与正文
    await import('./admin/styles/admin.css');
    const { default: AdminApp } = await import('./admin/AdminApp');
    createRoot(root).render(
      <StrictMode>
        <AdminApp />
      </StrictMode>,
    );
  } else {
    await import('./styles.css');
    const { default: App } = await import('./App');
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

boot();
