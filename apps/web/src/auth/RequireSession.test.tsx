// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { RequireSession } from './RequireSession.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has <dialog> but not showModal/close; the browser's modal focus handling isn't tested here.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

// D-034 / J13 timeout warning, 2 minutes before the limit, from the times the server sends.
const calls: string[] = [];
function serve(idleInMs: number, absoluteInMs: number) {
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    calls.push(`${init.method} ${path}`);
    const now = Date.now();
    const extended = init.method === 'POST' ? 30 * 60_000 : idleInMs;
    return new Response(JSON.stringify({ user: { id: 1, email: 'a@x.gov.sg' } }), {
      headers: {
        'content-type': 'application/json',
        'x-session-idle-expires-at': String(now + Math.min(extended, absoluteInMs)),
        'x-session-absolute-expires-at': String(now + absoluteInMs),
      },
    });
  });
}

async function mount() {
  document.body.innerHTML = '<div id="root"></div>';
  const router = createMemoryRouter([{ path: '/', element: <RequireSession />, children: [{ index: true, element: <button>Page button</button> }] }]);
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<RouterProvider router={router} />));
  await act(async () => vi.advanceTimersByTimeAsync(5_000));
  return root;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  calls.length = 0;
});

it('warns 2 minutes before the idle limit; Escape counts as "Stay signed in"', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serve(90_000, 12 * 60 * 60_000);
  const root = await mount();
  const dialog = document.querySelector('dialog')!;
  expect(dialog.open).toBe(true);
  expect(dialog.textContent).toContain("You'll be signed out soon");
  expect(dialog.textContent).toMatch(/you'll be signed out at \d{1,2}:\d{2} [ap]m because you haven't used Postwoman/);
  expect([...dialog.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Stay signed in', 'Sign out']);
  await act(async () => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  expect(calls).toContain('POST /api/auth/session');
  expect(dialog.open).toBe(false);
  act(() => root.unmount());
});

it('the 12-hour warning has no extend button', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serve(90_000, 90_000);
  const root = await mount();
  const dialog = document.querySelector('dialog')!;
  expect(dialog.open).toBe(true);
  expect(dialog.textContent).toContain("You'll need to sign in again soon");
  expect([...dialog.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['OK']);
  act(() => root.unmount());
});

it('no warning while more than 2 minutes are left; polling is a GET', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serve(10 * 60_000, 12 * 60 * 60_000);
  const root = await mount();
  expect(document.querySelector('dialog')!.open).toBe(false);
  await act(async () => vi.advanceTimersByTimeAsync(30_000));
  expect(calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  act(() => root.unmount());
});

it('a failed session check (not a 401) offers "Try again"', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
  const root = await mount();
  expect(document.body.textContent).toContain("We couldn't load Postwoman. Check your connection and try again.");
  serve(10 * 60_000, 12 * 60 * 60_000);
  await act(async () => document.querySelector<HTMLButtonElement>('main button')!.click());
  expect(document.body.textContent).toContain('Page button');
  act(() => root.unmount());
});

it('keystrokes and clicks extend the session at most once per 5 minutes (D-059)', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serve(25 * 60_000, 12 * 60 * 60_000);
  const root = await mount();
  const posts = () => calls.filter((c) => c === 'POST /api/auth/session').length;
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })));
  expect(posts()).toBe(0); // within 5 min of loading
  await act(async () => vi.advanceTimersByTimeAsync(5 * 60_000));
  await act(async () => document.dispatchEvent(new PointerEvent('pointerdown')));
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' })));
  expect(posts()).toBe(1);
  act(() => root.unmount());
});
