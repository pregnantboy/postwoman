import { imageHost, isAllowedImageSrc } from '@postwoman/contracts';
import { fileEntry, imageFileId } from './file-status.js';

// S-033 (D-134 (4), editor.html#image-flagged): an image from outside IMAGE_HOSTS is drawn as a dashed danger box
// in the editor and the idle body, never fetched. Stored HTML is untouched; the message flag says how to fix it.
// S-138 (UX-72 uploading, checking, infected, scan-failed, wrong-type): an uploaded image is a box with its name
// until its file is `ready`, so its URL is never fetched before then (SA-67 §6).
// Kept out of extensions.ts so the idle body (CampaignLayout's chunk) doesn't pull in the editor.

const ALERT =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>';
const WHY: Record<string, string> = { infected: 'has a virus', wrong_type: 'not the type it says', not_found: 'not a file you uploaded', unsupported: 'couldn’t be checked', removed: 'removed by Postman' };

function box(doc: Document, className: string, label: string): HTMLElement {
  const el = doc.createElement('span');
  el.className = className;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  el.setAttribute('contenteditable', 'false');
  return el;
}

/** The box for `src`, or null if a message may load it now or it is empty. `alt` names an uploaded image the server hasn't. */
export function flaggedImage(doc: Document, src: string, alt = ''): HTMLElement | null {
  const value = src.trim();
  const id = imageFileId(value);
  if (id) {
    const file = fileEntry(id);
    if (file.status === 'ready') return null;
    const name = file.name || alt.trim() || 'Image';
    if (file.status === 'uploading' || file.status === 'pending') {
      const uploading = file.status === 'uploading';
      const wait = box(doc, 'img-box--wait', uploading ? `${name}, uploading, ${file.pct ?? 0}%` : `${name}, checking for viruses`);
      wait.append(uploading ? `Uploading ${name}…` : `Checking ${name} for viruses…`);
      if (uploading) {
        const bar = doc.createElement('span');
        bar.className = 'bar';
        bar.innerHTML = `<span style="width: ${file.pct ?? 0}%"></span>`;
        wait.append(bar);
      }
      return wait;
    }
    const bad = box(doc, 'img-flag', `${name}, ${WHY[file.status] ?? 'couldn’t be checked'}`);
    bad.innerHTML = ALERT;
    bad.append(name);
    return bad;
  }
  // An empty src loads nothing, and the blocker skips it too (blockers.ts imageProblemOf), so no box (D-140 (3)).
  if (!value || isAllowedImageSrc(value)) return null;
  const host = imageHost(value);
  const text = host ? `Image from ${host}` : 'Image without a web address';
  const flag = box(doc, 'img-flag', `${text}, not allowed`);
  flag.innerHTML = ALERT;
  flag.append(text);
  return flag;
}
