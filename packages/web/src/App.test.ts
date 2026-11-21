import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';

describe('App', () => {
  it('renders the playground heading', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('<h1>sentry-playground</h1>');
  });
});
