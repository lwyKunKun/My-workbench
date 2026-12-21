import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// 开发期 /api 转给 Spring 后端（8080）；前端自己只跑 5173
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  server: {
    // 钉死 IPv4 回环：Node 17+ 对 localhost 的解析顺序不定，可能只绑 ::1
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      // 后台 Sa-Token 约定路径（与 personal-work 对齐）
      '/login': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/logout': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/getInfo': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/getRouters': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/system': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/monitor': { target: 'http://127.0.0.1:8080', changeOrigin: true },
    },
  },
});
