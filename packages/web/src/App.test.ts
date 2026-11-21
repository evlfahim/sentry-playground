import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';

describe('App', () => {
  it('renders the playground heading', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('<h1>sentry-playground</h1>');
  });

  it('renders the JSON input textarea', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('<textarea');
  });

  it('renders the JSON tree view', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('JSON Tree');
  });
});
