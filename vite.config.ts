import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // CON6 / decision Q2: the backend serves no CORS, so development traffic
      // goes through this same-origin proxy. The backend has no "/api" prefix,
      // so the prefix is stripped before forwarding (e.g. "/api/rooms" -> "/rooms").
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
