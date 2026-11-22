# sentry-playground

> A local-first, DoS-safe regex and JSON playground with live explanations, RFC 9535-aligned JSONPath, and TypeScript conversion.

[![Tests](https://github.com/terria1020/sentry-playground/actions/workflows/test.yml/badge.svg)](https://github.com/terria1020/sentry-playground/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
  - [Monorepo Structure](#monorepo-structure)
  - [Package Diagram](#package-diagram)
  - [Message Protocol](#message-protocol)
  - [Data Flow](#data-flow)
- [Quick Start](#quick-start)
  - [Prerequisites](#prerequisites)
  - [Install Dependencies](#install-dependencies)
  - [Run the Web App](#run-the-web-app)
  - [Run the VS Code Extension](#run-the-vs-code-extension)
- [Usage](#usage)
  - [Regex Playground](#regex-playground)
  - [JSON Playground](#json-playground)
  - [JSONPath / jq Query](#jsonpath--jq-query)
  - [TypeScript Conversion](#typescript-conversion)
- [VS Code Extension](#vs-code-extension)
  - [Commands](#commands)
  - [Keyboard Shortcuts](#keyboard-shortcuts)
  - [Settings](#settings)
  - [Context Menu Integration](#context-menu-integration)
- [Converting to a Standalone VS Code Plugin](#converting-to-a-standalone-vs-code-plugin)
  - [Step 1: Understand the Architecture](#step-1-understand-the-architecture)
  - [Step 2: Prepare the Core Library](#step-2-prepare-the-core-library)
  - [Step 3: Prepare the Webview Bundle](#step-3-prepare-the-webview-bundle)
  - [Step 4: Build the Extension](#step-4-build-the-extension)
  - [Step 5: Package and Distribute](#step-5-package-and-distribute)
  - [Step 6: Publish to the Marketplace](#step-6-publish-to-the-marketplace)
- [Testing](#testing)
- [API Reference](#api-reference)
  - [Core Library](#core-library)
  - [Bridge Layer](#bridge-layer)
  - [Web Worker Client](#web-worker-client)
  - [Webview Client](#webview-client)
- [Safety](#safety)
- [License](#license)

---

## Features

| Feature | Description |
|---------|-------------|
| **Regex Testing** | Live match extraction with step-limit DoS protection, human-readable explanations via `regexp-tree` AST analysis, and pattern generation from selection. |
| **JSON Playground** | Interactive tree view with depth coloring, expand/collapse, click-to-copy JSONPath/jq paths, format/beautify, and minify. |
| **JSONPath / jq** | RFC 9535-compliant JSONPath queries with bracket notation, jq syntax support, and bidirectional path conversion. |
| **TypeScript Conversion** | JSON-to-TypeScript type generation with configurable interface names, banner comments, and prettier formatting. |
| **UX** | Filter/search modes, query history, example presets, click-to-copy paths, and live result panels. |
| **Architecture** | Decoupled `core` library (pure functions), `web` UI package, and `vscode` extension package. Web Workers / Webview bridge for background execution. |
| **Safety** | DoS-safe regex execution with ReDoS detection, step counting, input validation, and no external network calls. |

---

## Architecture

### Monorepo Structure

```
sentry-playground/
├── package.json              # Root workspace config
├── vitest.config.ts          # Root Vitest config
├── packages/
│   ├── core/                 # Pure-function library (no UI, no framework deps)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts      # Public exports
│   │       ├── regex/
│   │       │   ├── execute.ts  # DoS-safe regex execution
│   │       │   └── analyze.ts  # regexp-tree analysis & explanations
│   │       ├── json/
│   │       │   ├── parse.ts    # JSON parse/stringify
│   │       └── jsonpath/
│   │           ├── query.ts    # JSONPath + jq queries, path conversion
│   │       └── typescript/
│   │           ├── convert.ts  # JSON → TypeScript types
│   ├── web/                  # Standalone web UI (React + Vite)
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   └── src/
│   │       ├── main.tsx      # Web app entry point
│   │       ├── App.tsx       # Main app component
│   │       ├── components/   # UI components (RegexPanel, JsonTreeView, etc.)
│   │       └── workers/      # Web Worker client + worker script
│   └── vscode/               # VS Code extension
│       ├── package.json      # Extension manifest (commands, keybindings, settings)
│       ├── tsconfig.json
│       ├── tsconfig.webview.json
│       ├── vite.config.ts    # Webview bundle config
│       └── src/
│           ├── extension.ts  # Extension entry (activate/deactivate)
│           ├── bridge.ts     # Host ↔ core bridge (validated request/response)
│           ├── protocol.ts   # Shared message types (no vscode/DOM deps)
│           ├── webviewHtml.ts# CSP-safe HTML generator
│           └── webview/      # Webview UI (reuses packages/web components)
│               ├── main.tsx  # Webview entry point
│               ├── App.tsx   # Webview app (tabbed, with presets & history)
│               ├── client.ts # WebviewClient (acquireVsCodeApi bridge)
│               └── WebviewRegexPanel.tsx
│               └── WebviewJsonPathPanel.tsx
```

### Package Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        VS Code Extension                            │
│  ┌──────────────────┐    ┌──────────────────────────────────────┐  │
│  │  extension.ts    │    │  webview/ (React UI)                 │  │
│  │  (activate/      │    │  ┌────────────────────────────────┐  │  │
│  │   deactivate)    │◄──►│  │  App.tsx ──► Tabs: JSON/Regex/  │  │  │
│  └────────┬─────────┘    │  │  JSONPath, Presets, History    │  │  │
│           │              │  └────────────────────────────────┘  │  │
│           │  postMessage │  ┌────────────────────────────────┐  │  │
│           │◄────────────►│  │  client.ts (WebviewClient)     │  │  │
│           │              │  │  acquireVsCodeApi()            │  │  │
│           │              │  └────────────────────────────────┘  │  │
│           │              └──────────────────────────────────────┘  │
│           │                                                         │
│           ▼                                                         │
│  ┌──────────────────┐    ┌──────────────────────────────────────┐  │
│  │  bridge.ts       │    │  webviewHtml.ts                      │  │
│  │  validateRequest │    │  generate CSP HTML with nonce        │  │
│  │  executeRequest  │    └──────────────────────────────────────┘  │
│  └────────┬─────────┘                                             │
│           │                                                       │
│           ▼                                                       │
│  ┌──────────────────┐                                             │
│  │  @sentry-playground/core │  (pure functions, no deps on vscode) │
│  └──────────────────┘                                             │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                        Standalone Web App                           │
│  ┌──────────────────┐    ┌──────────────────────────────────────┐  │
│  │  App.tsx         │    │  workers/playground.worker.ts        │  │
│  │  (React UI)      │◄──►│  (Web Worker: regex, JSONPath, etc.) │  │
│  └────────┬─────────┘    └──────────────────────────────────────┘  │
│           │                                                         │
│           ▼                                                         │
│  ┌──────────────────┐                                             │
│  │  @sentry-playground/core │  (same pure functions)               │
│  └──────────────────┘                                             │
└─────────────────────────────────────────────────────────────────────┘
```

### Message Protocol

The extension and webview communicate via a shared message protocol defined in `packages/vscode/src/protocol.ts`.

**Webview → Extension (request):**
```typescript
{ id: number, type: 'regex-execute' | 'regex-analyze' | 'jsonpath-query' | 'jq-query' | 'json-parse' | 'json-stringify' | 'ts-convert', ...data }
```

**Extension → Webview (response):**
```typescript
{ id: number, type: string, success: boolean, data?: T, error?: string }
```

**Extension → Webview (push, no id):**
```typescript
{ type: 'host-show-view', view: 'json' | 'regex' | 'jsonpath' | 'typescript' }
```

### Data Flow

```
User types regex pattern
    │
    ▼
┌─────────────┐     postMessage      ┌─────────────┐
│  Webview UI │ ──────────────────►  │  Extension   │
│  (React)    │                      │  Host        │
└─────────────┘                      └──────┬──────┘
                                             │ validateRequest
                                             │ executeRequest
                                             ▼
                                      ┌─────────────┐
                                      │   core/      │
                                      │ regex/       │
                                      │ execute.ts   │
                                      └─────────────┘
                                             │
                                             │ postMessage
                                             ▼
┌─────────────┐     postMessage      ┌─────────────┐
│  Webview UI │ ◄──────────────────  │  Extension   │
│  (React)    │                      │  Host        │
└─────────────┘                      └─────────────┘
```

---

## Quick Start

### Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+ (for workspace support)
- **VS Code** 1.85+ (for the extension)

### Install Dependencies

```bash
# Clone the repository
git clone https://github.com/terria1020/sentry-playground.git
cd sentry-playground

# Install all workspace dependencies
npm install
```

### Run the Web App

```bash
# Start the development server with hot-reload
npm run dev

# Open http://localhost:5173 in your browser
```

### Run the VS Code Extension

```bash
# Build the webview bundle first (required)
npm run build

# Open the project in VS Code, then press F5 (or run the "Extension" debug config)
# This launches a VS Code Extension Development Host with the extension loaded.
```

Alternatively, from the command line:

```bash
# Build everything
npm run build

# Package the extension
cd packages/vscode && npm run package

# Install the .vsix file into VS Code
# code --install-extension packages/vscode/sentry-playground-0.1.0.vsix
```

---

## Usage

### Regex Playground

1. Open the **Regex** tab in the playground.
2. Enter a regex pattern (e.g., `\b\w+@\w+\.\w+\b`).
3. Enter text to test against.
4. The panel shows:
   - **Matches**: Each match with its value, index, and capturing groups.
   - **Explanation**: Human-readable breakdown of each regex component.
   - **Safety**: If the pattern is ReDoS-prone, it is rejected before execution.

**Example patterns:**
- Email: `\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b`
- URL: `https?://[^\s]+`
- Date: `\d{4}-\d{2}-\d{2}`

### JSON Playground

1. Open the **JSON** tab.
2. Paste or type JSON into the input area.
3. The parser validates in real-time, showing errors with line/column info.
4. Switch between sub-tabs:
   - **Tree View**: Interactive expandable/collapsible tree with depth coloring.
   - **Formatted**: Pretty-printed JSON output.
   - **TypeScript**: Click "Convert to TypeScript" to generate type declarations.

**Example JSON:**
```json
{
  "name": "sentry-playground",
  "version": "0.1.0",
  "features": ["regex", "jsonpath", "typescript"],
  "config": {
    "maxDepth": 10,
    "timeout": 5000,
    "debug": false
  }
}
```

### JSONPath / jq Query

1. Open the **JSONPath** tab (requires valid JSON in the JSON tab).
2. Enter a JSONPath expression (e.g., `$.config.timeout`) or a jq expression (e.g., `.config.timeout`).
3. Switch between **JSONPath** and **jq** modes.
4. Results show matched values with their paths.

**Supported JSONPath features:**
- Bracket notation: `$['key']`
- Wildcards: `$[*]`
- Recursive descent: `$..key`
- Filter expressions: `$[?(@.price > 10)]`
- Slice: `$[1:3]`
- All result types: `value`, `path`, `pointer`, `parent`, `parentProperty`, `all`

### TypeScript Conversion

1. Open the **JSON** tab and enter valid JSON.
2. Switch to the **TypeScript** sub-tab.
3. Click **Convert to TypeScript**.
4. The generated TypeScript interfaces are displayed and can be copied.

**Example input:**
```json
{
  "name": "sentry-playground",
  "version": "0.1.0",
  "config": {
    "maxDepth": 10,
    "debug": false
  }
}
```

**Example output:**
```typescript
/* Auto-generated by sentry-playground */

export interface Root {
  name: string;
  version: string;
  config: Config;
}

export interface Config {
  maxDepth: number;
  debug: boolean;
}
```

---

## VS Code Extension

### Commands

| Command ID | Title | Description |
|------------|-------|-------------|
| `sentry-playground.regex` | Open Regex Playground | Opens the Regex Playground webview panel. |
| `sentry-playground.jsonpath` | Open JSONPath Playground | Opens the JSONPath Playground webview panel. |
| `sentry-playground.typescript` | Open TypeScript Converter | Opens the TypeScript Converter webview panel. |
| `sentry-playground.explainRegex` | Explain Regex | Explains the regex pattern at the current cursor position (or selected text). |
| `sentry-playground.convertToTypeScript` | Convert Selection to TypeScript | Converts the selected JSON text to TypeScript types and copies to clipboard. |
| `sentry-playground.bridge.executeRegex` | (Internal) Execute Regex | Programmatic API: `{ input, pattern, options? }` → `RegexResult`. |
| `sentry-playground.bridge.analyzeRegex` | (Internal) Analyze Regex | Programmatic API: `{ pattern, flags? }` → `RegexAnalysis`. |
| `sentry-playground.bridge.queryJsonPath` | (Internal) Query JSONPath | Programmatic API: `{ json, path, options? }` → `JSONPathQueryResult`. |
| `sentry-playground.bridge.queryJq` | (Internal) Query jq | Programmatic API: `{ json, jqExpr, options? }` → `JSONPathQueryResult`. |
| `sentry-playground.bridge.parseJson` | (Internal) Parse JSON | Programmatic API: `{ input }` → `JSONParseResult`. |
| `sentry-playground.bridge.stringifyJson` | (Internal) Stringify JSON | Programmatic API: `{ json, indent? }` → `string`. |
| `sentry-playground.bridge.convertToTypeScript` | (Internal) Convert to TypeScript | Programmatic API: `{ json, options? }` → `TSConversionResult`. |

### Keyboard Shortcuts

| Shortcut (Windows/Linux) | Shortcut (macOS) | Command |
|--------------------------|------------------|---------|
| `Ctrl+Shift+R` | `Cmd+Shift+R` | Open Regex Playground |
| `Ctrl+Shift+J` | `Cmd+Shift+J` | Open JSONPath Playground |
| `Ctrl+Shift+T` | `Cmd+Shift+T` | Open TypeScript Converter |

### Settings

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `sentryPlayground.regexMaxSteps` | `number` | `1000000` | Maximum number of steps for regex execution to prevent ReDoS. |
| `sentryPlayground.defaultJsonPathStyle` | `string` (`"jsonpath"` \| `"jq"`) | `"jsonpath"` | Default query style for JSONPath queries. |

### Context Menu Integration

Right-click in the editor to access:
- **Explain Regex** — Explains the regex pattern at the cursor or selected text.
- **Convert Selection to TypeScript** — Converts selected JSON text to TypeScript types.

---

## Converting to a Standalone VS Code Plugin

This project is already structured as a VS Code extension. The following guide explains how to prepare, build, package, and distribute it as a standalone `.vsix` file or publish it to the VS Code Marketplace.

### Step 1: Understand the Architecture

The project is a **monorepo** with three packages:

| Package | Role | Dependencies |
|---------|------|-------------|
| `@sentry-playground/core` | Pure-function library (regex, JSONPath, TS conversion) | `jsonpath-plus`, `regexp-tree` |
| `@sentry-playground/web` | React UI components | `react`, `react-dom`, `@sentry-playground/core` |
| `sentry-playground` (vscode) | VS Code extension | `@sentry-playground/core`, `@sentry-playground/web`, `json-schema-to-typescript`, `vscode` |

The `core` package exports **pure functions only** — no UI, no framework, no Node.js-specific APIs (except `json-schema-to-typescript` which is handled in the bridge layer). This separation allows the core to be reused in any host: the web app, the VS Code extension, or a future Electron app.

### Step 2: Prepare the Core Library

The core library is already production-ready. Verify it builds:

```bash
cd packages/core
npm run build
```

This compiles TypeScript to `packages/core/dist/` with `.js` and `.d.ts` files. The `package.json` exports:

```json
{
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  }
}
```

This means the core can be consumed as both an ES module and a CommonJS module.

### Step 3: Prepare the Webview Bundle

The webview UI is built by Vite into a single ES module at `packages/vscode/dist/webview/index.js`:

```bash
cd packages/vscode
npm run build:webview
```

The Vite config (`packages/vscode/vite.config.ts`) ensures:
- React components from `packages/web` are bundled in.
- Node.js-only dependencies (`json-schema-to-typescript`, `vscode`) are excluded.
- The output is a single file with inline dynamic imports (required by CSP).

### Step 4: Build the Extension

The extension host is compiled and bundled with esbuild:

```bash
cd packages/vscode
npm run package
```

This runs:
1. `tsc -p ./` — Compiles TypeScript to `packages/vscode/dist/`.
2. `esbuild src/extension.ts --bundle --outfile=dist/extension.js --external:vscode --external:json-schema-to-typescript --format=cjs --platform=node --target=node18`

The resulting `dist/extension.js` is a single CommonJS bundle (~340 KB) that can be loaded by VS Code.

### Step 5: Package and Distribute

#### Option A: Local Installation (.vsix)

```bash
cd packages/vscode
npm run package          # Build extension and webview
npx vsce package          # Create .vsix file
```

Install locally:
```bash
code --install-extension sentry-playground-0.1.0.vsix
```

#### Option B: Publish to VS Code Marketplace

1. **Create a VS Code Marketplace token:**
   - Go to https://dev.azure.com/your-org/_usersSettings/tokens
   - Create a personal access token with "Marketplace (Manage)" scope.

2. **Install vsce:**
   ```bash
   npm install -g @vscode/vsce
   ```

3. **Login and publish:**
   ```bash
   cd packages/vscode
   npx vsce login <publisher-name>
   npx vsce publish
   ```

#### Option C: GitHub Actions (CI/CD)

Add a `.github/workflows/publish.yml`:

```yaml
name: Publish Extension

on:
  release:
    types: [published]

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: cd packages/vscode && npx vsce package
      - run: cd packages/vscode && npx vsce publish --pat ${{ secrets.VSCE_TOKEN }}
```

### Step 6: Publish to the Marketplace

After publishing, your extension will be available at:
```
https://marketplace.visualstudio.com/items?publisher=<your-publisher>&itemName=sentry-playground
```

Users can install it via:
- VS Code: `Extensions` panel → Search "Sentry Playground" → Install
- CLI: `ext install <publisher>.sentry-playground`

---

## Testing

### Run All Tests

```bash
npm test
```

This runs Vitest across all packages (`core`, `web`, `vscode`).

### Run Tests for a Specific Package

```bash
# Core library tests (regex safety, JSONPath, TS conversion)
npm run test --workspace=packages/core

# Web UI tests (components, workers)
npm run test --workspace=packages/web

# VS Code extension tests (bridge, extension, compliance)
npm run test --workspace=packages/vscode
```

### Test Coverage

| Package | Test Files | Test Count |
|---------|-----------|------------|
| `core` | 6 files | 150+ tests |
| `web` | 6 files | 80+ tests |
| `vscode` | 5 files | 130+ tests |

**Total: 366+ tests** covering:
- Regex safety (ReDoS detection, step limits, invalid patterns)
- JSON parsing (valid/invalid, pretty-print detection, error line/column)
- JSONPath compliance (RFC 9535 test suite: basic paths, wildcards, recursive descent, slice, filter expressions, bracket notation, jq compatibility)
- TypeScript conversion (primitives, objects, arrays, nested types, circular references)
- VS Code bridge (command registration, message pipeline, settings propagation, error handling)
- Webview client (message passing, host messages, disposal)
- HTML generation (CSP, nonce, escaping)

### Watch Mode

```bash
npm run test:watch
```

---

## API Reference

### Core Library

#### `executeRegex(input, pattern, options?) → RegexResult`

Execute a regex pattern against input with DoS protection.

```typescript
import { executeRegex } from '@sentry-playground/core';

const result = executeRegex('hello world', /\w+/g, { maxSteps: 1000000 });
// { pattern: '\\w+', flags: 'g', valid: true, matches: [...], fullMatch: false, stepsTaken: 11 }
```

#### `analyzeRegex(pattern, flags?) → RegexAnalysis`

Analyze a regex pattern and generate a human-readable explanation.

```typescript
import { analyzeRegex } from '@sentry-playground/core';

const result = analyzeRegex('\\d{4}-\\d{2}-\\d{2}');
// { valid: true, source: '\\d{4}-\\d{2}-\\d{2}', flags: '', explanation: { description: '...', components: [...] } }
```

#### `queryJSONPath(json, path, options?) → JSONPathQueryResult`

Query a JSON value using a JSONPath expression.

```typescript
import { queryJSONPath } from '@sentry-playground/core';

const result = queryJSONPath({ store: { book: [{ title: 'Book A', price: 10 }] } }, '$.store.book[*].title');
// { path: '$.store.book[*].title', resultCount: 1, values: ['Book A'] }
```

#### `queryWithJq(json, jqExpr, options?) → JSONPathQueryResult`

Query JSON using a jq expression (converted to JSONPath internally).

```typescript
import { queryWithJq } from '@sentry-playground/core';

const result = queryWithJq({ store: { book: [{ title: 'Book A', price: 10 }] } }, '.store.book[*].title');
// { path: '$.store.book[*].title', resultCount: 1, values: ['Book A'] }
```

#### `parseJSON(input) → JSONParseResult`

Parse a JSON string with validation and error reporting.

```typescript
import { parseJSON } from '@sentry-playground/core';

const result = parseJSON('{"name": "test"}');
// { valid: true, value: { name: 'test' }, bytesParsed: 16, prettyPrinted: false }
```

#### `stringifyJSON(value, indent?) → string`

Stringify a JSON value with configurable indentation.

```typescript
import { stringifyJSON } from '@sentry-playground/core';

stringifyJSON({ a: 1 }, 2);
// '{\n  "a": 1\n}'
```

#### `convertToTypeScript(json, options?) → TSConversionResult`

Convert a JSON value to TypeScript types (browser-compatible, simple types).

```typescript
import { convertToTypeScript } from '@sentry-playground/core';

const result = convertToTypeScript({ name: 'test', count: 42 });
// { valid: true, code: 'export interface Root { name: string; count: number; }', lineCount: 3 }
```

#### `buildSchema(value) → unknown`

Build a JSON Schema object from a JSON value (used by the extension host for full TS conversion).

### Bridge Layer

#### `handleBridgeRequest(raw, settings?) → Promise<BridgeResponse>`

Validate and execute an untrusted request. Used for webview messages.

```typescript
import { handleBridgeRequest } from 'sentry-playground/bridge';

const response = await handleBridgeRequest(
  { id: 1, type: 'regex-execute', input: 'hello', pattern: '\\w+' },
  { regexMaxSteps: 1000000 }
);
// { id: 1, type: 'regex-execute', success: true, data: { ... } }
```

#### `runBridgeCommand(type, args, settings?) → Promise<result>`

Run a command invocation. Used by extension commands.

```typescript
import { runBridgeCommand } from 'sentry-playground/bridge';

const result = await runBridgeCommand('regex-execute', { input: 'hello', pattern: '\\w+' });
```

### Web Worker Client

#### `playgroundWorker.executeRegex(input, pattern, options?) → Promise<RegexResult>`

Execute regex in a Web Worker.

```typescript
import { playgroundWorker } from '@sentry-playground/web/workers';

await playgroundWorker.start();
const result = await playgroundWorker.executeRegex('hello', '\\w+');
```

### Webview Client

#### `webviewClient.executeRegex(input, pattern, options?) → Promise<RegexResult>`

Execute regex via the VS Code webview bridge.

```typescript
import { webviewClient } from 'sentry-playground/vscode/webview/client';

webviewClient.init();
const result = await webviewClient.executeRegex('hello', '\\w+');
```

---

## Safety

### DoS-Safe Regex Execution

The regex engine implements multiple layers of protection against ReDoS (Regular Expression Denial of Service):

1. **Heuristic Detection**: Before execution, the pattern is analyzed for known ReDoS-prone constructs:
   - Nested quantifiers: `(a+)+`, `(a*)*`, `(a\|a+)+`
   - Self-nesting groups with quantifiers at deeper levels
   - Character class quantifiers: `[a+]+`

2. **Step Counting**: Safe patterns execute with a step counter. Each match advances the counter by `match.length + 1`. If the counter exceeds `maxSteps` (default: 1,000,000), execution is aborted.

3. **Zero-Length Match Protection**: Infinite loops from zero-length matches are prevented by advancing `lastIndex` by 1.

4. **Pre-execution Rejection**: Patterns flagged as ReDoS-prone are rejected before any execution occurs, returning a clear error message.

### JSON Safety

- JSON parsing uses the native `JSON.parse` with error reporting (line/column).
- JSONPath queries use `jsonpath-plus` with `eval: 'safe'` to prevent JavaScript evaluation in filter expressions.
- TypeScript conversion uses `json-schema-to-typescript` which is a Node.js-only library, isolated in the extension host.

### No External Network Calls

The entire playground operates locally. No data is sent to external servers. All processing happens in-process (web app) or in the extension host (VS Code).

---

## License

MIT
