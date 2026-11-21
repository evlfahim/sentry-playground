import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Web components use the React 17+ automatic JSX runtime (tsconfig "jsx": "react-jsx").
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'happy-dom',
    include: ['packages/*/src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    testTimeout: 10000,
    pool: 'forks',
  },
});
