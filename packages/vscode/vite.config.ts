import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'node:path';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@sentry-playground/core': fileURLToPath(new URL('../../core/src/index.ts', import.meta.url)),
      '@sentry-playground/web': fileURLToPath(new URL('../../web/src/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist', 'webview'),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'src', 'webview', 'index.html'),
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name][extname]',
      },
    },
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    // Use esbuild to handle JSX/TSX in .jsx/.tsx files
    minify: false,
  },
  esbuild: {
    jsx: 'automatic',
  },
});
