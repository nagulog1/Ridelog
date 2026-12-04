import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The Vite app lives in frontend/; it builds to ../dist (the folder Vercel serves) and reads .env from the repo root.
export default defineConfig({
  envDir: '..',
  build: { outDir: '../dist', emptyOutDir: true },
  plugins: [react(), tailwindcss()],
  // maplibre 6 loads its worker by a relative URL, which Vite's dependency pre-bundling breaks.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
  preview: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
});
