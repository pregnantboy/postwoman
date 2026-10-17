import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './routes.js';

const render = (path: string) =>
  renderToString(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

describe('web shell', () => {
  it('has a page title, a skip link before everything else, and a main target', () => {
    const html = render('/login');
    expect(html).toContain('<title>Sign in · Postwoman</title>');
    expect(html.indexOf('Skip to main content')).toBeLessThan(html.indexOf('<header'));
    expect(html).toMatch(/<a class="skip-link" href="#main">/);
    expect(html).toMatch(/<main id="main" tabindex="-1">/);
  });

  it('renders a not-found page for unknown paths', () => {
    expect(render('/nope')).toContain('<title>Page not found · Postwoman</title>');
  });
});
