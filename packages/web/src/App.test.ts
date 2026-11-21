import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';

describe('App', () => {
  it('renders the playground heading', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('sentry-playground');
  });

  it('renders the JSON input textarea', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('<textarea');
  });

  it('renders the JSON tree view', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('JSON Tree');
  });

  it('renders the main navigation tabs', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('JSON');
    expect(html).toContain('Regex');
    expect(html).toContain('JSONPath');
  });

  it('renders the example presets section', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('Example Presets');
  });

  it('renders the query history section', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('Query History');
  });

  it('renders the footer', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('sentry-playground');
    expect(html).toContain('Local-first');
  });
});
