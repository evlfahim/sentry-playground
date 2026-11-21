import * as vscode from 'vscode';
import * as core from '@sentry-playground/core';

let regexPanel: RegexPanel | undefined;
let jsonPathPanel: JsonPathPanel | undefined;
let tsPanel: TsPanel | undefined;

export function activate(context: vscode.ExtensionContext) {
	// Register commands
	const regexDisposable = vscode.commands.registerCommand(
		'sentry-playground.regex',
		() => {
			if (!regexPanel) {
				regexPanel = new RegexPanel(context.extensionUri);
			}
			regexPanel.show();
		}
	);

	const jsonPathDisposable = vscode.commands.registerCommand(
		'sentry-playground.jsonpath',
		() => {
			if (!jsonPathPanel) {
				jsonPathPanel = new JsonPathPanel(context.extensionUri);
			}
			jsonPathPanel.show();
		}
	);

	const tsDisposable = vscode.commands.registerCommand(
		'sentry-playground.typescript',
		() => {
			if (!tsPanel) {
				tsPanel = new TsPanel(context.extensionUri);
			}
			tsPanel.show();
		}
	);

	const explainRegexDisposable = vscode.commands.registerCommand(
		'sentry-playground.explainRegex',
		async () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) {
				vscode.window.showErrorMessage('No active editor.');
				return;
			}

			const selection = editor.selection;
			if (!selection || selection.isEmpty) {
				vscode.window.showErrorMessage('No selection found.');
				return;
			}

			const pattern = editor.document.getText(selection);
			const maxSteps = vscode.workspace
				.getConfiguration('sentryPlayground')
				.get<number>('regexMaxSteps', 1000000);

			try {
				const analysis = core.analyzeRegex(pattern);
				const explanation = analysis.explanation;
				if (!explanation) {
					vscode.window.showErrorMessage('No explanation available for this pattern.');
					return;
				}
				const text = explanation.description + '\n\nComponents:\n' +
					explanation.components.map(c => `  ${c.fragment}: ${c.meaning}`).join('\n');
				await vscode.window.showInformationMessage(`Regex Explanation:\n\n${text}`);
			} catch (error) {
				vscode.window.showErrorMessage(
					`Failed to analyze regex: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
	);

	const convertToTypeScriptDisposable = vscode.commands.registerCommand(
		'sentry-playground.convertToTypeScript',
		async () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) {
				vscode.window.showErrorMessage('No active editor.');
				return;
			}

			const selection = editor.selection;
			if (!selection || selection.isEmpty) {
				vscode.window.showErrorMessage('No selection found.');
				return;
			}

			const jsonText = editor.document.getText(selection);
			const parseResult = core.parseJSON(jsonText);

			if (!parseResult.valid) {
				vscode.window.showErrorMessage(`Invalid JSON: ${parseResult.error}`);
				return;
			}

			try {
				const result = await core.convertToTypeScript(parseResult.value);
				if (!result.valid || !result.code) {
					vscode.window.showErrorMessage(
						`Failed to convert to TypeScript: ${result.error}`
					);
					return;
				}
				await vscode.env.clipboard.writeText(result.code);
				vscode.window.showInformationMessage('TypeScript types copied to clipboard.');
			} catch (error) {
				vscode.window.showErrorMessage(
					`Failed to convert to TypeScript: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
	);

	context.subscriptions.push(
		regexDisposable,
		jsonPathDisposable,
		tsDisposable,
		explainRegexDisposable,
		convertToTypeScriptDisposable
	);
}

export function deactivate() {
	// Clean up any resources
}

// ── Webview panel: Regex ─────────────────────────────────────────────────────

class RegexPanel {
	public static readonly viewType = 'sentry-playground-regex';

	private readonly _panel: vscode.WebviewPanel;
	private readonly _extensionUri: vscode.Uri;
	private _disposables: vscode.Disposable[] = [];

	constructor(extensionUri: vscode.Uri) {
		this._extensionUri = extensionUri;
		this._panel = vscode.window.createWebviewPanel(
			RegexPanel.viewType,
			'Regex Playground',
			vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
			}
		);

		this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

		this._panel.webview.onDidReceiveMessage(
			async (message: any) => {
				switch (message.type) {
					case 'regex-execute':
						await this._handleRegexExecute(message);
						break;
					case 'regex-analyze':
						await this._handleRegexAnalyze(message);
						break;
					default:
						vscode.window.showErrorMessage(`Unknown message type: ${message.type}`);
				}
			},
			null,
			this._disposables
		);
	}

	public show() {
		this._panel.reveal(vscode.ViewColumn.One);
		this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
	}

	public dispose() {
		this._panel.dispose();

		while (this._disposables.length) {
			const disposable = this._disposables.pop();
			if (disposable) {
				disposable.dispose();
			}
		}
	}

	private async _handleRegexExecute(message: any) {
		const { input, pattern, flags, maxSteps } = message;
		try {
			const result = core.executeRegex(input, pattern, {
				global: flags.includes('g'),
				maxSteps,
			});
			this._panel.webview.postMessage({
				type: 'regex-execute-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'regex-execute-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private async _handleRegexAnalyze(message: any) {
		const { pattern, flags } = message;
		try {
			const result = core.analyzeRegex(pattern, flags);
			this._panel.webview.postMessage({
				type: 'regex-analyze-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'regex-analyze-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private _getHtmlForWebview(webview: vscode.Webview) {
		const scriptUri = webview.asWebviewUri(
			vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview.js')
		);

		return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Regex Playground</title>
</head>
<body>
    <div id="root"></div>
    <script src="${scriptUri}"></script>
</body>
</html>`;
	}
}

// ── Webview panel: JSONPath ──────────────────────────────────────────────────

class JsonPathPanel {
	public static readonly viewType = 'sentry-playground-jsonpath';

	private readonly _panel: vscode.WebviewPanel;
	private readonly _extensionUri: vscode.Uri;
	private _disposables: vscode.Disposable[] = [];

	constructor(extensionUri: vscode.Uri) {
		this._extensionUri = extensionUri;
		this._panel = vscode.window.createWebviewPanel(
			JsonPathPanel.viewType,
			'JSONPath Playground',
			vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
			}
		);

		this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

		this._panel.webview.onDidReceiveMessage(
			async (message: any) => {
				switch (message.type) {
					case 'jsonpath-query':
						await this._handleJsonPathQuery(message);
						break;
					case 'jq-query':
						await this._handleJqQuery(message);
						break;
					case 'json-parse':
						await this._handleJsonParse(message);
						break;
					default:
						vscode.window.showErrorMessage(`Unknown message type: ${message.type}`);
				}
			},
			null,
			this._disposables
		);
	}

	public show() {
		this._panel.reveal(vscode.ViewColumn.One);
		this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
	}

	public dispose() {
		this._panel.dispose();

		while (this._disposables.length) {
			const disposable = this._disposables.pop();
			if (disposable) {
				disposable.dispose();
			}
		}
	}

	private async _handleJsonPathQuery(message: any) {
		const { json, path } = message;
		try {
			const result = core.queryJSONPath(json, path);
			this._panel.webview.postMessage({
				type: 'jsonpath-query-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'jsonpath-query-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private async _handleJqQuery(message: any) {
		const { json, filter } = message;
		try {
			const result = core.queryWithJq(json, filter);
			this._panel.webview.postMessage({
				type: 'jq-query-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'jq-query-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private async _handleJsonParse(message: any) {
		const { json } = message;
		try {
			const result = core.parseJSON(json);
			this._panel.webview.postMessage({
				type: 'json-parse-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'json-parse-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private _getHtmlForWebview(webview: vscode.Webview) {
		const scriptUri = webview.asWebviewUri(
			vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview.js')
		);

		return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>JSONPath Playground</title>
</head>
<body>
    <div id="root"></div>
    <script src="${scriptUri}"></script>
</body>
</html>`;
	}
}

// ── Webview panel: TypeScript ────────────────────────────────────────────────

class TsPanel {
	public static readonly viewType = 'sentry-playground-typescript';

	private readonly _panel: vscode.WebviewPanel;
	private readonly _extensionUri: vscode.Uri;
	private _disposables: vscode.Disposable[] = [];

	constructor(extensionUri: vscode.Uri) {
		this._extensionUri = extensionUri;
		this._panel = vscode.window.createWebviewPanel(
			TsPanel.viewType,
			'TypeScript Converter',
			vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
			}
		);

		this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

		this._panel.webview.onDidReceiveMessage(
			async (message: any) => {
				switch (message.type) {
					case 'ts-convert':
						await this._handleTsConvert(message);
						break;
					default:
						vscode.window.showErrorMessage(`Unknown message type: ${message.type}`);
				}
			},
			null,
			this._disposables
		);
	}

	public show() {
		this._panel.reveal(vscode.ViewColumn.One);
		this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
	}

	public dispose() {
		this._panel.dispose();

		while (this._disposables.length) {
			const disposable = this._disposables.pop();
			if (disposable) {
				disposable.dispose();
			}
		}
	}

	private async _handleTsConvert(message: any) {
		const { json } = message;
		try {
			const result = await core.convertToTypeScript(json);
			this._panel.webview.postMessage({
				type: 'ts-convert-result',
				id: message.id,
				result,
			});
		} catch (error) {
			this._panel.webview.postMessage({
				type: 'ts-convert-error',
				id: message.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	private _getHtmlForWebview(webview: vscode.Webview) {
		const scriptUri = webview.asWebviewUri(
			vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview.js')
		);

		return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TypeScript Converter</title>
</head>
<body>
    <div id="root"></div>
    <script src="${scriptUri}"></script>
</body>
</html>`;
	}
}
