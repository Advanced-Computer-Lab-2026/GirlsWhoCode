import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  ...(mode === 'req92-demo' ? { envDir: false, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') } } : {}),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    ...(mode === 'req92-demo' ? { host: '127.0.0.1', strictPort: true } : {}),
    proxy: {
      '/api': mode === 'req92-demo' ? 'http://127.0.0.1:5012' : 'http://localhost:5000',
    },
  },
}));
