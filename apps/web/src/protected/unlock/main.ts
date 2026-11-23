import { open, type KdfParams, type Key } from '@postwoman/crypto-protected';
import type { ProtectedKdf, ProtectedUnlocked } from '@postwoman/contracts';
import { frameCsp, letter, sanitiseUnlocked } from '@postwoman/templating/unlock';
import { answerFor, type Answer } from './copy.js';
import './unlock.css';

// The citizen unlock page (S-044, S-072; SA-66 §5, §6.3; legacy/frontend/src/components/protected/Protected.tsx). Plain
// DOM, no React, so citizens don't download the officer app. The password never leaves the page: a Worker derives K_auth
// (sent) and K_enc (kept), and the payload opens here. Then decrypt, sanitise, srcdoc (D-165): the message never enters
// this page's DOM, only a frame with no scripts and its own CSP, sized to its content.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('form');
const pw = $<HTMLInputElement>('pw');
const show = $<HTMLButtonElement>('show');
const openButton = $<HTMLButtonElement>('open');
const err = $<HTMLParagraphElement>('pw-err');
const status = $<HTMLParagraphElement>('status');
const id = new URLSearchParams(location.search).get('id') ?? '';
let kdf: KdfParams | null = null;
let busy = false;
let lockedUntil = 0;
const filesMeta = document.querySelector<HTMLMetaElement>('meta[name="pw-files-origin"]')?.content ?? '';
const filesOrigin = filesMeta.startsWith('http') ? filesMeta : undefined;

function setState(state: 'form' | 'opening' | Answer['state'] | 'message', error?: string) {
  document.body.dataset.state = state;
  $('notfound').hidden = state !== 'notfound';
  form.hidden = state === 'notfound';
  $('unlock').hidden = state === 'message';
  $('message').hidden = state !== 'message';
  err.hidden = !error;
  err.textContent = error ?? '';
  // Only a wrong password (or none typed) marks the field; a lock, the IP limit or a fault isn't the field's fault.
  pw.setAttribute('aria-invalid', String(state === 'wrong'));
  pw.setAttribute('aria-describedby', error ? 'pw-hint pw-err' : 'pw-hint');
  const locked = state === 'locked';
  openButton.setAttribute('aria-disabled', String(locked || state === 'opening'));
  if (locked) openButton.setAttribute('aria-describedby', 'pw-err');
  else openButton.removeAttribute('aria-describedby');
  openButton.textContent = state === 'opening' ? 'Opening…' : 'Open message';
  status.textContent = state === 'opening' ? 'Opening your message.' : '';
}

const post = (path: string, body: object) =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' }, body: JSON.stringify(body) });

function refused(a: Answer) {
  if (a.state === 'notfound') return setState('notfound');
  if (a.state === 'locked') {
    lockedUntil = a.retryAt;
    setTimeout(() => lockedUntil <= Date.now() && setState('form'), Math.max(0, a.retryAt - Date.now()) + 500);
  }
  setState(a.state, a.error);
  pw.focus();
}

function derive(password: string, params: KdfParams): Promise<{ key: string; encKey: Key } | null> {
  const worker = new Worker(new URL('./derive.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<{ key: string; encKey: Key } | null>) => resolve(e.data);
    worker.onerror = () => resolve(null);
    worker.postMessage({ password, kdf: params });
  }).finally(() => worker.terminate()) as Promise<{ key: string; encKey: Key } | null>;
}

async function loadKdf() {
  if (!id) return setState('notfound');
  try {
    const res = await post('/api/protected/kdf', { id });
    if (res.ok) kdf = ((await res.json()) as ProtectedKdf).kdf;
    else refused(answerFor(res.status, await res.json().catch(() => ({}))));
  } catch {
    // Offline: tried again on Open message.
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || lockedUntil > Date.now()) return;
  if (!pw.value.trim()) return refused({ state: 'wrong', error: 'Enter the password from the email.' });
  busy = true;
  setState('opening');
  try {
    if (!kdf) await loadKdf();
    // loadKdf showed not found or the IP limit; anything else (offline) is a try-again.
    if (!kdf) return document.body.dataset.state === 'opening' && refused(answerFor(0, {}));
    const keys = await derive(pw.value, kdf);
    if (!keys) return refused(answerFor(0, {}));
    const res = await post('/api/protected/unlock', { id, key: keys.key });
    if (!res.ok) return refused(answerFor(res.status, await res.json().catch(() => ({}))));
    const { payload } = (await res.json()) as ProtectedUnlocked;
    const html = sanitiseUnlocked(await open(payload, keys.encKey, id), filesOrigin);
    pw.value = '';
    show$(letter(html, location.origin, frameCsp(location.origin, filesOrigin)));
    setState('message');
    document.title = 'Your message · Postman';
    $('message').focus();
  } catch {
    refused(answerFor(0, {}));
  } finally {
    busy = false;
  }
});

/**
 * The message in the frame, as tall as its content (D-165): allow-same-origin lets this page read the frame's height, never
 * run anything in it. Measured on load, on each image load and on any resize after.
 */
function show$(srcdoc: string) {
  const frame = $<HTMLIFrameElement>('frame');
  const fit = () => {
    const doc = frame.contentDocument;
    if (doc) frame.style.height = `${doc.documentElement.scrollHeight}px`;
  };
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    fit();
    for (const img of doc.images) img.addEventListener('load', fit);
    new ResizeObserver(fit).observe(doc.documentElement);
  }, { once: true });
  frame.srcdoc = srcdoc;
}

show.addEventListener('click', () => {
  const shown = pw.type === 'password';
  pw.type = shown ? 'text' : 'password';
  show.setAttribute('aria-pressed', String(shown));
});

void loadKdf();
