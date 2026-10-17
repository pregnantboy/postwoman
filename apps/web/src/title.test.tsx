// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it } from 'vitest';
import { routes } from './routes.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// UX-10: the browser title must be the page's, not index.html's static fallback.
it.each([
  ['/login', 'Sign in · Postwoman'],
  ['/nope', 'Page not found · Postwoman'],
])('sets document.title on a client render of %s', async (path, title) => {
  document.head.innerHTML = '<title>Postwoman</title>';
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />));
  expect(document.title).toBe(title);
  act(() => root.unmount());
});

it('renders the error page with its own title', async () => {
  document.head.innerHTML = '<title>Postwoman</title>';
  document.body.innerHTML = '<div id="root"></div>';
  const boom = () => {
    throw new Error('boom');
  };
  const { path, element, errorElement } = routes[0]!;
  const router = createMemoryRouter([{ path, element, errorElement, children: [{ index: true, Component: boom }] }]);
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<RouterProvider router={router} />));
  expect(document.title).toBe('Something went wrong · Postwoman');
  expect(document.body.textContent).not.toContain('boom');
  act(() => root.unmount());
});
