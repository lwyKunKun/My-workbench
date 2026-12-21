import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const root = document.getElementById('root')!;

async function boot() {
  if (location.pathname.startsWith('/admin')) {
    const { default: AdminApp } = await import('./admin/AdminApp');
    createRoot(root).render(
      <StrictMode>
        <AdminApp />
      </StrictMode>,
    );
  } else {
    const { default: App } = await import('./App');
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

boot();
