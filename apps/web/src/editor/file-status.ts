import { useSyncExternalStore } from 'react';
import { extensionOf, isUploadedImageSrc, type FileState, type FileStatus } from '@postwoman/contracts';
import { api, ApiError } from '../api.js';

// S-138 images and S-036 attachments (SA-67 §5, §6, §10; UX-72): what this tab knows about each uploaded file the
// message refers to, keyed by the id in its URL. The editor's image boxes, the idle body and the page's blockers read
// it; the uploader (upload.ts) writes progress into it. A file it hasn't seen is fetched once, then polled every 2 s
// while pending. An uploaded image is never fetched by its URL until it is `ready` (its URL answers 403 till then).
// Small on purpose: the campaign page's layout, which is in the app's main chunk, imports it.

export type Known = FileStatus | 'not_found' | 'uploading';
export interface FileEntry {
  status: Known;
  /** The officer's name for it, once the server or the uploader has said. */
  name?: string;
  size?: number;
  /** Upload progress, 0-100, while `uploading`. */
  pct?: number;
}

const POLL_MS = 2_000;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const IMAGE_PATH = new RegExp(`^/images/(${UUID})\\.(?:png|jpg|gif)$`);
const ATTACHMENT_PATH = new RegExp(`^/a/(${UUID})$`);

let filesOrigin: string | undefined;
/** FILES_PUBLIC_ORIGIN from the draft (SA-67 §6.1): set once the campaign loads, before anything is drawn. */
export const setFilesOrigin = (origin: string | undefined) => void (filesOrigin = origin);
export const getFilesOrigin = () => filesOrigin;

/** The file id of an uploaded image's src, or null (SA-67 §6.1's exact pattern, through contracts' prefix). */
export function imageFileId(src: string): string | null {
  return isUploadedImageSrc(src, filesOrigin) ? (IMAGE_PATH.exec(src.slice(filesOrigin!.length))?.[1] ?? null) : null;
}
/** The file id of an attachment link, `<app origin>/a/<uuid>`, or null. */
export function attachmentFileId(href: string): string | null {
  if (!href.startsWith(`${location.origin}/`)) return null;
  return ATTACHMENT_PATH.exec(href.slice(location.origin.length))?.[1] ?? null;
}

/** Every uploaded file the body refers to, with the officer's own words for it (alt text or link text), in order. */
export function filesIn(html: string): { id: string; label: string }[] {
  if (!html.includes('/images/') && !html.includes('/a/')) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = new Map<string, string>();
  for (const el of doc.querySelectorAll<HTMLElement>('img[src], a[href]')) {
    const id = el instanceof HTMLImageElement ? imageFileId(el.getAttribute('src') ?? '') : attachmentFileId(el.getAttribute('href') ?? '');
    if (id && !out.has(id)) out.set(id, (el instanceof HTMLImageElement ? el.alt : el.textContent ?? '').trim());
  }
  return [...out].map(([id, label]) => ({ id, label }));
}

const entries = new Map<string, FileEntry>();
const listeners = new Set<() => void>();
let version = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};

export function setFile(id: string, entry: FileEntry) {
  entries.set(id, entry);
  changed();
  if (entry.status === 'pending') poll();
}
export const forgetFile = (id: string) => void (entries.delete(id) && changed());

async function fetchOne(id: string) {
  try {
    const f = await api<FileState>('GET', `/api/files/${id}`);
    // An upload in progress here is newer than the server's pending row.
    if (entries.get(id)?.status !== 'uploading') entries.set(id, { status: f.status, name: f.name, size: f.size });
  } catch (err) {
    if (entries.get(id)?.status === 'uploading') return;
    // A 404 is an unknown id or another officer's file (SA-67 §7). Anything else (offline, a 5xx) says nothing about
    // the file: it stays pending and the poll asks again, rather than telling the officer it isn't theirs.
    if (err instanceof ApiError && err.status === 404) entries.set(id, { status: 'not_found' });
    else entries.set(id, { ...entries.get(id), status: 'pending' });
  }
}
function poll() {
  if (timer) return;
  timer = setTimeout(async () => {
    timer = undefined;
    const pending = [...entries].filter(([, e]) => e.status === 'pending').map(([id]) => id);
    await Promise.all(pending.map(fetchOne));
    changed();
    if ([...entries.values()].some((e) => e.status === 'pending')) poll();
  }, POLL_MS);
}

/** What's known about a file; the first ask fetches it (and shows as pending meanwhile). */
export function fileEntry(id: string): FileEntry {
  const known = entries.get(id);
  if (known) return known;
  const first: FileEntry = { status: 'pending' };
  entries.set(id, first);
  void fetchOne(id).then(() => {
    changed();
    if (entries.get(id)?.status === 'pending') poll();
  });
  return first;
}

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
/** Re-renders when any file's state changes. */
export const useFilesVersion = () => useSyncExternalStore(subscribe, () => version);
export const onFilesChange = subscribe;

/** "PNG", "JPEG", "PDF": the type a file's name claims, for "isn't really a …" (UX-72 wrong-type). */
const typeWord = (name: string) => ({ jpg: 'JPEG', jpeg: 'JPEG' })[extensionOf(name)] ?? (extensionOf(name).toUpperCase() || 'file of that type');

/**
 * The officer's fix for a file that can't be used, or `wait` while it is uploading or being checked (UX-72 editor.html
 * flags, SA-70 notes). `name` is the officer's own words for it; absent, the file isn't theirs and has no name here.
 */
export function fileFix(status: Known, name: string | undefined): string | null {
  const it = name || 'This file';
  switch (status) {
    case 'ready': return null;
    case 'uploading':
    case 'pending': return `Wait for the virus check on ${name || 'your file'}.`;
    case 'infected': return `${it} has a virus. It was deleted. Remove it from the message.`;
    case 'unsupported': return `${it} couldn’t be checked for viruses, so it can’t be used. Password-protected files can’t be checked. Remove it from the message.`;
    case 'wrong_type': return `${it} isn’t really a ${typeWord(name ?? '')}. Remove it and upload the real file.`;
    case 'not_found': return name ? `${name} isn’t a file you uploaded. Remove it and upload your own copy.` : 'This file isn’t one you uploaded. Remove it and upload your own copy.';
    case 'removed': return `${it} was removed by Postman and can’t be used. Remove it from the message.`; // D-205
    default: return `${it} couldn’t be checked for viruses. Remove it and upload it again.`; // scan_failed, abandoned
  }
}
