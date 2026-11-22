/**
 * Builds the HTML document that hosts the webview UI.
 *
 * Kept free of `vscode` imports so it can be unit-tested; the extension passes
 * in the values it gets from the `vscode.Webview` (script URI, CSP source).
 */

import type { WebviewView } from './protocol';

export interface WebviewHtmlOptions {
  /** `webview.asWebviewUri(...)` of the bundled webview script (dist/webview/index.js). */
  scriptUri: string;
  /** `webview.cspSource`. */
  cspSource: string;
  /** Per-render nonce; only the script carrying it may run. */
  nonce: string;
  /** View shown when the app first renders. */
  view: WebviewView;
  /** Document title. */
  title: string;
}

const NONCE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Returns a random 32-character alphanumeric nonce for the Content-Security-Policy. */
export function createNonce(random: () => number = Math.random): string {
  let nonce = '';
  for (let i = 0; i < 32; i++) {
    nonce += NONCE_CHARS.charAt(Math.floor(random() * NONCE_CHARS.length));
  }
  return nonce;
}

/** Escapes a value for use in HTML text or a double-quoted attribute. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getWebviewHtml(options: WebviewHtmlOptions): string {
  const cspSource = escapeHtml(options.cspSource);
  const nonce = escapeHtml(options.nonce);
  const csp = [
    "default-src 'none'",
    `style-src ${cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}'`,
    `img-src ${cspSource} data:`,
    `font-src ${cspSource}`,
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp};">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(options.title)}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
      background: #ffffff;
      color: #333;
      overflow-x: hidden;
    }
    #root {
      width: 100%;
      min-height: 100vh;
    }
  </style>
</head>
<body>
  <div id="root" data-view="${escapeHtml(options.view)}"></div>
  <script type="module" nonce="${nonce}" src="${escapeHtml(options.scriptUri)}"></script>
</body>
</html>
`;
}
