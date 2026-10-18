// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { draftKey, useDraftSave } from './useDraftSave.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// SA I5: one save in flight; the next sends the version the last returned. SA I7: unsaved edits
// sit in sessionStorage until saved.
let hook: ReturnType<typeof useDraftSave>;
function Harness() {
  hook = useDraftSave({ campaignId: 7, version: 1, storageKey: draftKey(1, 7) });
  return null;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  sessionStorage.clear();
});

it('serialises saves and chains versions; storage is cleared once saved', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const sent: { version: number }[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as { version: number; subject?: string };
    sent.push(body);
    maxInFlight = Math.max(maxInFlight, ++inFlight);
    await new Promise((r) => setTimeout(r, 50));
    inFlight--;
    const { version, ...message } = body;
    return Response.json({ version: version + 1, updatedAt: new Date().toISOString(), message });
  });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Harness />));

  await act(async () => {
    hook.change({ subject: 'a' });
    expect(JSON.parse(sessionStorage.getItem(draftKey(1, 7))!)).toEqual({ version: 1, edits: { subject: 'a' } });
    const first = hook.flush();
    hook.change({ subject: 'ab' });
    const second = hook.flush();
    await vi.advanceTimersByTimeAsync(200);
    await Promise.all([first, second]);
  });
  expect(maxInFlight).toBe(1);
  expect(sent.map((s) => s.version)).toEqual([1, 2]);
  expect(sessionStorage.getItem(draftKey(1, 7))).toBeNull();
  act(() => root.unmount());
});

it('a 4xx other than 409/429 waits for "Try again" instead of retrying', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let calls = 0;
  vi.stubGlobal('fetch', async () => {
    calls++;
    return Response.json({ code: 'api_validation', message: 'too long' }, { status: 400 });
  });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Harness />));
  await act(async () => {
    hook.change({ bodyHtml: 'x' });
    await hook.flush();
    await vi.advanceTimersByTimeAsync(30_000);
  });
  expect(calls).toBe(1);
  expect(hook.state.kind).toBe('failed');
  act(() => root.unmount());
});
