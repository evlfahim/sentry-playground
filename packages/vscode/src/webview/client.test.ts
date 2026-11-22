import { describe, it, expect, vi, afterEach } from 'vitest';
import { WebviewClient, type VsCodeApi } from './client';
import { handleBridgeRequest } from '../bridge';
import { HOST_SHOW_VIEW } from '../protocol';

/** Delivers a message to the client the way the extension host does. */
function receive(data: unknown) {
  window.dispatchEvent(new MessageEvent('message', { data }));
}

/** A fake webview API that records everything posted to the host. */
function recordingApi() {
  const sent: Array<Record<string, unknown>> = [];
  const api: VsCodeApi = {
    postMessage: (message: unknown) => {
      sent.push(message as Record<string, unknown>);
    },
  };
  return { api, sent };
}

/** A fake webview API that answers requests through the real bridge, like the extension does. */
function bridgedApi(settings = {}) {
  const api: VsCodeApi = {
    postMessage: (message: unknown) => {
      void handleBridgeRequest(message, settings).then(receive);
    },
  };
  return api;
}

const clients: WebviewClient[] = [];
function makeClient(api: VsCodeApi) {
  const client = new WebviewClient(api).init();
  clients.push(client);
  return client;
}

afterEach(() => {
  while (clients.length) clients.pop()?.dispose();
});

describe('WebviewClient message passing', () => {
  it('posts requests with an id and the worker-compatible fields', () => {
    const { api, sent } = recordingApi();
    const client = makeClient(api);

    // Never answered; dispose() in afterEach rejects them, so swallow that.
    client.executeRegex('abc', 'b', { global: true }).catch(() => {});
    client.queryWithJq({ a: 1 }, '.a').catch(() => {});

    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ id: 1, type: 'regex-execute', input: 'abc', pattern: 'b', options: { global: true } });
    expect(sent[1]).toMatchObject({ id: 2, type: 'jq-query', json: { a: 1 }, jqExpr: '.a' });
    expect(client.pendingCount).toBe(2);
  });

  it('resolves with the response data matched by id', async () => {
    const { api } = recordingApi();
    const client = makeClient(api);

    const first = client.stringifyJSON({ a: 1 });
    const second = client.stringifyJSON({ b: 2 });

    receive({ id: 2, type: 'json-stringify', success: true, data: 'second' });
    receive({ id: 1, type: 'json-stringify', success: true, data: 'first' });

    await expect(first).resolves.toBe('first');
    await expect(second).resolves.toBe('second');
    expect(client.pendingCount).toBe(0);
  });

  it('rejects with the error from a failed response', async () => {
    const { api } = recordingApi();
    const client = makeClient(api);

    const pending = client.parseJSON('{');
    receive({ id: 1, type: 'json-parse', success: false, error: 'boom' });

    await expect(pending).rejects.toThrow('boom');
  });

  it('ignores responses with unknown ids', async () => {
    const { api } = recordingApi();
    const client = makeClient(api);

    const pending = client.stringifyJSON(1);
    receive({ id: 99, type: 'json-stringify', success: true, data: 'nope' });
    expect(client.pendingCount).toBe(1);

    receive({ id: 1, type: 'json-stringify', success: true, data: '1' });
    await expect(pending).resolves.toBe('1');
  });

  it('notifies host message listeners and supports unsubscribing', () => {
    const { api } = recordingApi();
    const client = makeClient(api);
    const listener = vi.fn();

    const unsubscribe = client.onHostMessage(listener);
    receive({ type: HOST_SHOW_VIEW, view: 'regex' });
    expect(listener).toHaveBeenCalledWith({ type: HOST_SHOW_VIEW, view: 'regex' });

    unsubscribe();
    receive({ type: HOST_SHOW_VIEW, view: 'json' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects pending requests on dispose and refuses new ones', async () => {
    const { api } = recordingApi();
    const client = makeClient(api);

    const pending = client.stringifyJSON({});
    client.dispose();

    await expect(pending).rejects.toThrow('Client disposed');
    await expect(client.stringifyJSON({})).rejects.toThrow('disposed');
  });

  it('rejects when no webview API is available', async () => {
    const client = new WebviewClient(undefined).init();
    clients.push(client);

    await expect(client.stringifyJSON({})).rejects.toThrow(/acquireVsCodeApi/);
    expect(client.pendingCount).toBe(0);
  });
});

describe('WebviewClient round trip through the bridge', () => {
  it('runs regex, JSONPath, jq and stringify requests', async () => {
    const client = makeClient(bridgedApi());

    const regex = await client.executeRegex('a1b22', '\\d+', { global: true });
    expect(regex.valid).toBe(true);
    expect(regex.matches.map((m) => m.value)).toEqual(['1', '22']);

    const json = { store: { items: [{ name: 'x' }, { name: 'y' }] } };
    const jsonPath = await client.queryJSONPath(json, '$.store.items[*].name');
    expect(jsonPath.values).toEqual(['x', 'y']);

    const jq = await client.queryWithJq(json, '.store.items[0].name');
    expect(jq.values).toEqual(['x']);

    await expect(client.stringifyJSON({ a: 1 }, '')).resolves.toBe('{"a":1}');
  });

  it('surfaces bridge validation errors as rejections', async () => {
    const client = makeClient(bridgedApi());
    await expect(client.executeRegex('abc', 'b', { maxSteps: -1 })).rejects.toThrow(/maxSteps/);
  });
});
