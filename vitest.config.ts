import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/**/*.test.ts'],
    testTimeout: 10000,
  },
  // Inline CJS dependencies so vitest can handle them properly
  optimizeDeps: {
    include: ['regexp-tree'],
  },
});
