import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      // Use core's TypeScript sources directly so the web app bundles it
      // (no need to build core first, and no bare import left in the browser bundle).
      '@sentry-playground/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
    },
  },
});
