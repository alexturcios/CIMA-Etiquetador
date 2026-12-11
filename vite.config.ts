import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`          → dist/ (GitHub Pages, rutas relativas)
// `npm run build:offline`  → dist-offline/etiquetas.html (un solo archivo, sin CDN)
export default defineConfig(({ mode }) => {
  const offline = mode === 'offline';
  return {
    base: './',
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: offline ? [viteSingleFile()] : [],
    build: {
      outDir: offline ? 'dist-offline' : 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 4000,
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
