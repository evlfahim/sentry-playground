/**
 * Webview entry point (bundled by vite.config.ts into dist/webview/index.js).
 *
 * The extension host generates the HTML (see src/webviewHtml.ts) with a
 * `#root` element whose `data-view` attribute says which view to show first.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isWebviewView } from '../protocol';
import { webviewClient } from './client';
import App from './App';

// Start listening for responses and host messages before anything renders.
webviewClient.init();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element');
}

const view = container.dataset.view;

createRoot(container).render(
  <StrictMode>
    <App initialView={isWebviewView(view) ? view : 'json'} />
  </StrictMode>,
);
