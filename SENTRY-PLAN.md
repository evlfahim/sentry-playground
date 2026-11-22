# sentry-playground

> A local-first, DoS-safe regex and JSON playground with live explanations, RFC 9535-aligned JSONPath, and TypeScript conversion, architected with a decoupled core for seamless VS Code extension integration.

Task: Regex and JSON playground: test regexes with live matches and explanations, format and query JSON with JSONPath, convert JSON to TypeScript types; later a VS Code plugin #plugin #vscode #web

## Why it is better than what exists
- terria1020/string-helper: Adds TypeScript conversion, regex explanations, RFC 9535 JSONPath, and safety mechanisms.
- andrii-habchak/JSONPath-Lens: Adds regex explanations, TypeScript conversion, local-first web/VSCode portability, and safer regex execution.
- treetrail/treetrail: Brings RFC 9535 compliance concepts and linear-time safety to a web/TypeScript playground context.
- bensblueprints/wrangle-toolbox-mvp: Adds regex explanations, JSONPath/jq support, and TypeScript conversion while remaining open-source and free.

## Features
- Regex: Live matches, step-limited safety, human-readable explanations, pattern generation from selection.
- JSON: Interactive tree view, JSONPath query (RFC 9535 style), jq syntax, TypeScript type conversion.
- UX: Filter/Search modes, query history, example presets, click-to-copy paths, format/beautify.
- Architecture: Core library separated from UI, Web Worker for background execution, VS Code adapter layer.
- Safety: DoS-safe regex execution, input validation, no external network calls.

## Stack
TypeScript, Vite, React, jsonpath-plus, regexp-tree, json-schema-to-typescript, Web Workers

## Becoming a plugin
Monorepo structure with `core` and `web` packages. `core` exports pure functions for regex, JSONPath, and TS conversion. `web` provides the UI. VS Code extension imports `core` directly, uses VS Code APIs to bridge commands, and embeds `web` as a webview, ensuring zero coupling between core logic and the extension host.

## Steps
- [x] 1. Initialize monorepo with `core` and `web` packages; configure TypeScript, Vite, and Vitest; add initial tests for regex safety and JSON parsing.
- [x] 2. Implement regex engine wrapper in `core` with step-limit safety, live match extraction, and error handling.
- [x] 3. Integrate `regexp-tree` in `core` to analyze regex patterns and generate human-readable explanations.
- [x] 4. Build JSON tree viewer in `web` with depth coloring, expand/collapse, and click-to-copy JSONPath/jq paths.
- [x] 5. Integrate `jsonpath-plus` in `core` with RFC 9535 configuration options and jq syntax support.
- [x] 6. Add JSON-to-TypeScript conversion in `core` using `json-schema-to-typescript` with configurable output.
- [x] 7. Create Web Worker in `web` to offload regex and JSONPath execution, ensuring UI responsiveness.
- [x] 8. Develop UI components for filter/search modes, query history, example presets, and live result panels.
- [x] 9. Refactor `core` exports to expose only pure functions; remove all UI dependencies from `core` package.
- [x] 10. Scaffold VS Code extension project; define `package.json` with activation events, commands, and webview configuration.
- [ ] 11. Refactor packages/vscode/src/extension.ts to use the new bridge.ts for command handling, ensuring proper disposal of webview panels and correct message payload mapping.
- [ ] 12. Update packages/vscode/src/bridge.ts to handle configuration settings (regexMaxSteps) and ensure all core function calls return standardized success/error responses compatible with the webview.
- [ ] 13. Verify the VS Code extension builds successfully with tsc and npm run build, and confirm that the core library is correctly bundled or resolved for CommonJS consumption.
- [ ] 14. Embed `web` UI as a webview in VS Code extension; implement message passing between webview and extension.
- [ ] 15. Add integration tests for VS Code extension commands and verify JSONPath compliance against test suite.
- [ ] 16. Write comprehensive README with run instructions, architecture diagram, and step-by-step guide to convert to a standalone VS Code plugin.
