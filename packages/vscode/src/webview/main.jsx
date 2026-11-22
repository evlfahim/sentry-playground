/**
 * Webview entry point.
 *
 * Initializes the React app and the WebviewClient for communication with the
 * extension host.
 */

import { createRoot } from 'react-dom/client';
import { webviewClient } from './client';
import App from './App';

// Initialize the webview client so it can receive messages from the extension host
webviewClient.init();

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
