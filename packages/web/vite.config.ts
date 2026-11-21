import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
  },
  build: {
    rollupOptions: {
      external: [
        '@sentry-playground/core',
        'jsonpath-plus',
        'regexp-tree',
        'json-schema-to-typescript',
      ],
      output: {
        globals: {
          '@sentry-playground/core': 'core',
          'jsonpath-plus': 'jsonpathPlus',
          'regexp-tree': 'regexpTree',
          'json-schema-to-typescript': 'jsonSchemaToTypescript',
        },
      },
    },
  },
  resolve: {
    alias: {
      '@sentry-playground/core': '@sentry-playground/core/dist/index.js',
    },
  },
});
