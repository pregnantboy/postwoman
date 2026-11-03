import { imageHost, isAllowedImageSrc } from '@postwoman/contracts';

// S-033 (D-134 (4), editor.html#image-flagged): an image from outside IMAGE_HOSTS is drawn as a dashed danger box
// in the editor and the idle body, never fetched. Stored HTML is untouched; the message flag says how to fix it.
// Kept out of extensions.ts so the idle body (CampaignLayout's chunk) doesn't pull in the editor.

/** The box for `src`, or null if a message may load it or it is empty. */
export function flaggedImage(doc: Document, src: string): HTMLElement | null {
  // An empty src loads nothing, and the blocker skips it too (blockers.ts imageProblemOf), so no box (D-140 (3)).
  if (!src.trim() || isAllowedImageSrc(src.trim())) return null;
  const host = imageHost(src.trim());
  const text = host ? `Image from ${host}` : 'Image without a web address';
  const box = doc.createElement('span');
  box.className = 'img-flag';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${text}, not allowed`);
  box.setAttribute('contenteditable', 'false');
  box.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>';
  box.append(text);
  return box;
}
