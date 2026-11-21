/**
 * Web Worker module for the playground.
 *
 * Provides a background worker for CPU-intensive operations (regex, JSONPath,
 * TypeScript conversion) and a client to communicate with it.
 */

export { PlaygroundWorkerClient, playgroundWorker } from './client';
export type { PlaygroundWorkerClient as PlaygroundWorkerClientType } from './client';
