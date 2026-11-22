import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path with forward slashes, so `$1` can be appended on Windows too. */
const posix = (...segments: string[]) => path.resolve(__dirname, ...segments).replace(/\\/g, '/');

/**
 * Builds the webview UI (src/webview/main.tsx) into a single ES module at
 * dist/webview/index.js. The extension generates the HTML page itself
 * (src/webviewHtml.ts), so there is no HTML entry here.
 */
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  resolve: {
    alias: [
      // Deep imports such as '@sentry-playground/web/components/JsonTreeView'
      // resolve to the packages' TypeScript sources.
      { find: /^@sentry-playground\/core\/(.+)$/, replacement: `${posix('../core/src')}/$1` },
      { find: /^@sentry-playground\/core$/, replacement: posix('../core/src/index.ts') },
      { find: /^@sentry-playground\/web\/(.+)$/, replacement: `${posix('../web/src')}/$1` },
      { find: /^@sentry-playground\/web$/, replacement: posix('../web/src/index.ts') },
    ],
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: path.resolve(__dirname, 'dist', 'webview'),
    emptyOutDir: true,
    target: 'es2020',
    modulePreload: false,
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'src', 'webview', 'main.tsx'),
      output: {
        format: 'es',
        entryFileNames: 'index.js',
        assetFileNames: '[name][extname]',
        // One file: the webview CSP only allows the nonce'd entry script.
        inlineDynamicImports: true,
      },
    },
  },
});
