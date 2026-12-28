import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // App is served under /visits/ in production; local dev stays at /.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5190,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5210',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
