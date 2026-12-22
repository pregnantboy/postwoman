// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// S-163 (UX-75 §2): the demo shows the sign-in code in the login page's status line. Two bugs found on the live demo:
// the code never showed after the landing page's handover, and it vanished when the 30 s resend wait ended.
const EMAIL = 'tan.mei@example.gov.sg';
const CODE = 'K7QX2MPA';
const calls: string[] = [];
const status = () => document.getElementById('login-status')!;
const flush = () => act(async () => vi.advanceTimersByTimeAsync(0));

function serve({ demo }: { demo: boolean }) {
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    calls.push(`${init.method} ${path}`);
    const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (path === '/api/auth/config') return json({ contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: '', recipientAllowlist: true, singpassVerifiedEmail: false, demo });
    if (path === '/api/auth/otp') return json({ email: EMAIL, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 });
    if (path.startsWith('/api/demo/otp')) return json({ code: CODE });
    return new Response(JSON.stringify({ code: 'not_found', message: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } });
  });
}

let root: Root;
// A fresh module graph each time: contact.ts caches /api/auth/config for the whole app.
async function mount(state: { email: string } | null) {
  const { LoginPage } = await import('./LoginPage.js');
  document.body.innerHTML = '<div id="root"></div>';
  const router = createMemoryRouter([{ path: '/login', element: <LoginPage /> }], { initialEntries: [{ pathname: '/login', state }] });
  root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<RouterProvider router={router} />));
  await flush();
}
async function typeAndSend() {
  const input = document.querySelector<HTMLInputElement>('input[type="email"], input[name="email"], #email')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, EMAIL);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => input.form!.requestSubmit());
  await flush();
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  calls.length = 0;
});

it('demo, handed over from the landing page: the first send shows its code', async () => {
  serve({ demo: true });
  await mount({ email: EMAIL });
  expect(calls).toContain('POST /api/auth/otp');
  expect(calls).toContain(`GET /api/demo/otp?email=${encodeURIComponent(EMAIL)}`);
  expect(status().textContent).toBe(`Your demo code is ${CODE}.`);
});

it('demo: the code stays on screen after the 30 s resend wait; the end of the wait is only for screen readers', async () => {
  serve({ demo: true });
  await mount(null);
  await typeAndSend();
  expect(status().textContent).toBe(`Your demo code is ${CODE}.`);
  await act(async () => vi.advanceTimersByTimeAsync(31_000));
  expect(status().textContent).toContain(`Your demo code is ${CODE}.`);
  expect(status().className).not.toContain('sr-only');
  const added = [...status().querySelectorAll('.sr-only')].map((e) => e.textContent);
  expect(added).toEqual(['You can now ask for a new code.']);
});

it('not the demo: no code is fetched, and the end of the wait replaces the line for screen readers, as before', async () => {
  serve({ demo: false });
  await mount(null);
  await typeAndSend();
  expect(calls.some((c) => c.includes('/api/demo/otp'))).toBe(false);
  await act(async () => vi.advanceTimersByTimeAsync(31_000));
  expect(status().textContent).toBe('You can now ask for a new code.');
  expect(status().className).toContain('sr-only');
});
