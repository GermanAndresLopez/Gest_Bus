import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// En producción el `dist/` se sirve en `/` y la API PHP en `/api` (mismo dominio).
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: {
    port: 5173,
    proxy: {
      // Solo se usa con VITE_BACKEND=php en desarrollo.
      '/api': { target: process.env.VITE_PHP_PROXY ?? 'http://localhost:8000', changeOrigin: true },
    },
  },
  build: { sourcemap: false },
  test: { environment: 'node' },
});
