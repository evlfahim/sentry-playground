import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Web components use the React 17+ automatic JSX runtime (tsconfig "jsx": "react-jsx").
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      // Test web against core's sources so core does not need to be built first.
      '@sentry-playground/core': fileURLToPath(
        new URL('./packages/core/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['packages/*/src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    testTimeout: 10000,
    pool: 'forks',
  },
});
