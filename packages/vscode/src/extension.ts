import * as vscode from 'vscode';
import * as fs from 'node:fs';
import {
	BRIDGE_COMMANDS,
	BRIDGE_REQUEST_TYPES,
	formatRegexAnalysis,
	handleBridgeRequest,
	isBridgeRequestType,
	runBridgeCommand,
	type BridgeSettings,
} from './bridge';
import { HOST_SHOW_VIEW, type HostMessage, type WebviewView } from './protocol';
import { createNonce, escapeHtml, getWebviewHtml } from './webviewHtml';

const CONFIG_SECTION = 'sentryPlayground';

let output: vscode.OutputChannel | undefined;
const panels = new Map<string, PlaygroundPanel>();

function getSettings(): BridgeSettings {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return { regexMaxSteps: config.get<number>('regexMaxSteps', 1000000) };
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** Returns the selected text in the active editor, or undefined (with an error shown). */
function getSelectedText(): string | undefined {
	const editor = vscode.window.activeTextEditor;
	if (!editor) {
		vscode.window.showErrorMessage('No active editor.');
		return undefined;
	}
	if (editor.selection.isEmpty) {
		vscode.window.showErrorMessage('No selection found.');
		return undefined;
	}
	return editor.document.getText(editor.selection);
}

export function activate(context: vscode.ExtensionContext) {
	output = vscode.window.createOutputChannel('Sentry Playground');
	context.subscriptions.push(output);

	// ── Programmatic bridge commands ────────────────────────────────────────
	// Each takes the request payload as its single argument and resolves to the
	// `core` result, so other code in the extension host can call e.g.
	//   await vscode.commands.executeCommand('sentry-playground.bridge.executeRegex', { input, pattern })
	for (const type of BRIDGE_REQUEST_TYPES) {
		context.subscriptions.push(
			vscode.commands.registerCommand(BRIDGE_COMMANDS[type], (args: unknown) =>
				runBridgeCommand(type, args, getSettings()),
			),
		);
	}

	// ── Playground panels ───────────────────────────────────────────────────
	const openPanel = (spec: PanelSpec) => {
		const existing = panels.get(spec.viewType);
		if (existing) {
			existing.show();
			return;
		}
		const panel = new PlaygroundPanel(context.extensionUri, spec, () => panels.delete(spec.viewType));
		panels.set(spec.viewType, panel);
	};

	context.subscriptions.push(
		vscode.commands.registerCommand('sentry-playground.regex', () => openPanel(REGEX_PANEL)),
		vscode.commands.registerCommand('sentry-playground.jsonpath', () => openPanel(JSONPATH_PANEL)),
		vscode.commands.registerCommand('sentry-playground.typescript', () => openPanel(TS_PANEL)),
	);

	// ── Editor selection commands ───────────────────────────────────────────
	// These accept an optional argument (pattern / JSON text) so they can also
	// be invoked programmatically, and resolve to the `core` result.
	context.subscriptions.push(
		vscode.commands.registerCommand(
			'sentry-playground.explainRegex',
			async (patternArg?: unknown) => {
				const pattern = typeof patternArg === 'string' ? patternArg : getSelectedText();
				if (pattern === undefined) {
					return undefined;
				}

				try {
					const analysis = await runBridgeCommand('regex-analyze', { pattern }, getSettings());
					const text = formatRegexAnalysis(analysis);
					if (output) {
						output.clear();
						output.appendLine(`Regex: /${pattern}/`);
						output.appendLine('');
						output.appendLine(text);
						output.show(true);
					}
					if (!analysis.valid) {
						vscode.window.showErrorMessage(`Invalid regex: ${analysis.error ?? 'unknown error'}`);
					}
					return analysis;
				} catch (error) {
					vscode.window.showErrorMessage(`Failed to analyze regex: ${errorMessage(error)}`);
					return undefined;
				}
			},
		),

		vscode.commands.registerCommand(
			'sentry-playground.convertToTypeScript',
			async (jsonArg?: unknown) => {
				const jsonText = typeof jsonArg === 'string' ? jsonArg : getSelectedText();
				if (jsonText === undefined) {
					return undefined;
				}

				try {
					const parsed = await runBridgeCommand('json-parse', { input: jsonText });
					if (!parsed.valid) {
						vscode.window.showErrorMessage(`Invalid JSON: ${parsed.error ?? 'unknown error'}`);
						return undefined;
					}

					const result = await runBridgeCommand('ts-convert', { json: parsed.value });
					if (!result.valid || result.code === undefined) {
						vscode.window.showErrorMessage(
							`Failed to convert to TypeScript: ${result.error ?? 'unknown error'}`,
						);
						return result;
					}

					await vscode.env.clipboard.writeText(result.code);
					if (output) {
						output.clear();
						output.appendLine(result.code);
						output.show(true);
					}
					vscode.window.showInformationMessage('TypeScript types copied to clipboard.');
					return result;
				} catch (error) {
					vscode.window.showErrorMessage(`Failed to convert to TypeScript: ${errorMessage(error)}`);
					return undefined;
				}
			},
		),
	);
}

export function deactivate() {
	for (const panel of panels.values()) {
		panel.dispose();
	}
	panels.clear();
	output = undefined;
}

// ── Webview panels ───────────────────────────────────────────────────────────

interface PanelSpec {
	viewType: string;
	title: string;
	/** View the embedded app shows when this panel opens or is re-revealed. */
	view: WebviewView;
}

const REGEX_PANEL: PanelSpec = {
	viewType: 'sentry-playground-regex',
	title: 'Regex Playground',
	view: 'regex',
};

const JSONPATH_PANEL: PanelSpec = {
	viewType: 'sentry-playground-jsonpath',
	title: 'JSONPath Playground',
	view: 'jsonpath',
};

const TS_PANEL: PanelSpec = {
	viewType: 'sentry-playground-typescript',
	title: 'TypeScript Converter',
	view: 'typescript',
};

/** Location of the Vite-built webview bundle (see vite.config.ts). */
const WEBVIEW_SCRIPT = ['dist', 'webview', 'index.js'] as const;

/**
 * A webview panel that embeds the playground UI (built from src/webview with
 * components from `packages/web`). Each request `{ id, type, ... }` the UI
 * sends is run through the bridge and answered with
 * `{ id, type, success, data | error }`.
 */
class PlaygroundPanel {
	private readonly _panel: vscode.WebviewPanel;
	private readonly _disposables: vscode.Disposable[] = [];
	private _disposed = false;

	constructor(
		private readonly _extensionUri: vscode.Uri,
		private readonly _spec: PanelSpec,
		private readonly _onDispose: () => void,
	) {
		this._panel = vscode.window.createWebviewPanel(
			_spec.viewType,
			_spec.title,
			vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
				localResourceRoots: [vscode.Uri.joinPath(_extensionUri, 'dist')],
			},
		);
		this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);

		this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
		this._panel.webview.onDidReceiveMessage(
			(message: unknown) => this._handleMessage(message),
			null,
			this._disposables,
		);
	}

	/** Reveals the panel and switches the embedded app back to this panel's view. */
	public show() {
		this._panel.reveal(vscode.ViewColumn.One);
		const message: HostMessage = { type: HOST_SHOW_VIEW, view: this._spec.view };
		void this._panel.webview.postMessage(message);
	}

	public dispose() {
		if (this._disposed) {
			return;
		}
		this._disposed = true;
		this._onDispose();
		this._panel.dispose();
		while (this._disposables.length) {
			this._disposables.pop()?.dispose();
		}
	}

	private async _handleMessage(message: unknown) {
		if (typeof message !== 'object' || message === null) {
			return;
		}
		const { id, type } = message as { id?: unknown; type?: unknown };
		// Requests carry an id so the UI can match the response; anything else
		// that is not a bridge request type is not for us.
		if (id === undefined && !isBridgeRequestType(type)) {
			return;
		}

		const response = await handleBridgeRequest(message, getSettings());
		if (!this._disposed) {
			await this._panel.webview.postMessage(response);
		}
	}

	private _getHtmlForWebview(webview: vscode.Webview): string {
		const scriptPath = vscode.Uri.joinPath(this._extensionUri, ...WEBVIEW_SCRIPT);
		if (!fs.existsSync(scriptPath.fsPath)) {
			return `<!DOCTYPE html><html lang="en"><body><p>The Sentry Playground webview has not been built.
Run <code>npm run build:webview</code> in packages/vscode.</p><p>Missing: ${escapeHtml(scriptPath.fsPath)}</p></body></html>`;
		}

		return getWebviewHtml({
			scriptUri: webview.asWebviewUri(scriptPath).toString(),
			cspSource: webview.cspSource,
			nonce: createNonce(),
			view: this._spec.view,
			title: this._spec.title,
		});
	}
}
