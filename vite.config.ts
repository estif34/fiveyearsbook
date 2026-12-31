import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fiveyearsbookPwaPlugin } from './vite.pwa.ts';

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), fiveyearsbookPwaPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  preview: {
    port: 4173,
    host: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
});
