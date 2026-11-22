/**
 * Message protocol shared by the extension host and the webview UI.
 *
 * This module has no dependency on `vscode` or the DOM, so it is compiled into
 * both the CommonJS extension bundle and the browser webview bundle.
 *
 * Requests (webview → host) and their responses (host → webview) use the same
 * shape as the web worker in `packages/web`:
 *   Webview → Extension:  { id, type, ...data }
 *   Extension → Webview:  { id, type, success, data | error }
 *
 * The host can additionally push messages that carry no `id`:
 *   Extension → Webview:  { type: 'host-show-view', view }
 */

/** The top-level views the webview app can show. */
export type WebviewView = 'json' | 'regex' | 'jsonpath' | 'typescript';

export const WEBVIEW_VIEWS: readonly WebviewView[] = ['json', 'regex', 'jsonpath', 'typescript'];

export function isWebviewView(value: unknown): value is WebviewView {
  return typeof value === 'string' && (WEBVIEW_VIEWS as readonly string[]).includes(value);
}

/** Host → webview: switch the visible view (sent when a command re-reveals a panel). */
export const HOST_SHOW_VIEW = 'host-show-view';

export interface HostShowViewMessage {
  type: typeof HOST_SHOW_VIEW;
  view: WebviewView;
}

/** Messages the host pushes to the webview without a matching request. */
export type HostMessage = HostShowViewMessage;

export function isHostMessage(value: unknown): value is HostMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const message = value as { type?: unknown; view?: unknown; id?: unknown };
  return message.id === undefined && message.type === HOST_SHOW_VIEW && isWebviewView(message.view);
}
