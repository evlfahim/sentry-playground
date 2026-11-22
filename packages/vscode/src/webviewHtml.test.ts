import { describe, it, expect } from 'vitest';
import { createNonce, escapeHtml, getWebviewHtml } from './webviewHtml';
import { HOST_SHOW_VIEW, WEBVIEW_VIEWS, isHostMessage, isWebviewView } from './protocol';

const baseOptions = {
  scriptUri: 'https://file+.vscode-resource.vscode-cdn.net/ext/dist/webview/index.js',
  cspSource: 'https://*.vscode-cdn.net',
  nonce: 'abc123',
  view: 'regex' as const,
  title: 'Regex Playground',
};

describe('createNonce', () => {
  it('returns 32 alphanumeric characters', () => {
    const nonce = createNonce();
    expect(nonce).toMatch(/^[A-Za-z0-9]{32}$/);
  });

  it('uses the supplied random source', () => {
    expect(createNonce(() => 0)).toBe('A'.repeat(32));
  });
});

describe('escapeHtml', () => {
  it('escapes markup and quotes', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('getWebviewHtml', () => {
  const html = getWebviewHtml(baseOptions);

  it('loads the bundled script with the nonce as an ES module', () => {
    expect(html).toContain(
      `<script type="module" nonce="abc123" src="${baseOptions.scriptUri}"></script>`,
    );
  });

  it('sets a restrictive CSP that only allows the nonce script', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'nonce-abc123'");
    expect(csp).toContain(`style-src ${baseOptions.cspSource} 'unsafe-inline'`);
    expect(csp).not.toContain("script-src 'unsafe-inline'");
  });

  it('passes the initial view on the root element', () => {
    expect(html).toContain('<div id="root" data-view="regex"></div>');
  });

  it('escapes the title', () => {
    const escaped = getWebviewHtml({ ...baseOptions, title: '<b>x</b>' });
    expect(escaped).toContain('<title>&lt;b&gt;x&lt;/b&gt;</title>');
  });
});

describe('protocol', () => {
  it('recognises views', () => {
    for (const view of WEBVIEW_VIEWS) {
      expect(isWebviewView(view)).toBe(true);
    }
    expect(isWebviewView('settings')).toBe(false);
    expect(isWebviewView(1)).toBe(false);
  });

  it('recognises host messages, but not responses', () => {
    expect(isHostMessage({ type: HOST_SHOW_VIEW, view: 'jsonpath' })).toBe(true);
    expect(isHostMessage({ type: HOST_SHOW_VIEW, view: 'nope' })).toBe(false);
    expect(isHostMessage({ id: 1, type: HOST_SHOW_VIEW, view: 'json' })).toBe(false);
    expect(isHostMessage(null)).toBe(false);
  });
});
