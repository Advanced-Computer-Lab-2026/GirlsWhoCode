import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const localApiPort = mode === 'req92-demo' ? '5012' : process.env.GWC_LOCAL_API_PORT || '5000';
  if (!/^[1-9]\d{0,4}$/.test(localApiPort) || Number(localApiPort) > 65535) throw new Error('GWC_LOCAL_API_PORT must be a valid local port.');
  return ({
  ...(mode === 'req92-demo' || process.env.GWC_LOCAL_API_PORT ? { envDir: false, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') } } : {}),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    ...(mode === 'req92-demo' ? { host: '127.0.0.1', strictPort: true } : {}),
    proxy: {
      // Mochi's World cafe socket (WebSocket upgrade); must precede '/api'.
      '/api/mochi-world/socket': { target: `http://127.0.0.1:${localApiPort}`, ws: true },
      '/api': `http://127.0.0.1:${localApiPort}`,
      // Forward hosted mock paths even when Vite is started with ordinary npm
      // dev. The backend independently gates these routes to isolated tests;
      // forwarding a path never enables mock payments on a normal backend.
      '/test-provider': `http://127.0.0.1:${localApiPort}`,
    },
  },
  });
});
