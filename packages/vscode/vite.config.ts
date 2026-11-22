import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@sentry-playground/core': path.resolve(__dirname, '../core/src/index.ts'),
      '@sentry-playground/web': path.resolve(__dirname, '../web/src/index.ts'),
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
        dir: path.resolve(__dirname, 'dist', 'webview'),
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
