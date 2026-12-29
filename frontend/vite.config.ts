import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import tailwindcss from '@tailwindcss/vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// 开发期 /api 转给 Spring 后端（8080）；前端自己只跑 5173
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
    // 避免多份 React 导致 Fast Refresh / hooks 失效
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      '@radix-ui/react-slot',
      'class-variance-authority',
      'clsx',
      'tailwind-merge',
      'lucide-react',
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/login': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/captchaImage': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/logout': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/getInfo': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/getRouters': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/system': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/monitor': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      // 工作台「生活 / 知识」BFF（物业费 / 阅读 / 个人 Wiki）
      '/life': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/bookmark': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      // 股票工作台（行情 / 估值 / 资金流 / 全维度）
      '/stock': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      // WebSocket 握手与连接（ws 协议透传）
      '/prompt': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/dev': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/ai': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/kb': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/github': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/flash': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/vault': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/mindmap': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/graphs': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/image': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/graph-plan': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/task': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/websocket': { target: 'http://127.0.0.1:8080', changeOrigin: true, ws: true },
    },
  },
});
