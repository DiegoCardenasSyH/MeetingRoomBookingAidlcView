import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Configuración de Vite para la SPA de Meeting Room Booking.
// - server/preview: proxy /api/ hacia la API (modelo mismo-origen del despliegue,
//   NFR2.1; en desarrollo la API corre en http://localhost:3000).
// - test: Vitest con jsdom (contrato de pruebas de la obra).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // La API expone /auth/login, /rooms… sin prefijo: se elimina /api.
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
  },
});
