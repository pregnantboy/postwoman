import { IMAGE_HOSTS, isAllowedImageSrc } from '@postwoman/contracts';
import { filterImages } from './images.js';
import { sanitiseEmailHtml, xss } from './xss-options.js';

// What the citizen unlock page needs (SA-66 §6.3, D-165), on its own subpath so its bundle carries neither mustache
// (the template client) nor cheerio (template(), the theme's text part).
export { letter } from './theme/letter.js';

/** Every <a> opens a new tab with no opener or referrer (D-165; allow-popups-to-escape-sandbox makes tabnabbing real). */
function linksToNewTab(html: string): string {
  return xss.filterXSS(html, {
    allowCommentTag: true,
    escapeHtml: (s) => s,
    onTag: (tag, raw, { isClosing }) => {
      if (tag !== 'a' || isClosing) return raw;
      const space = raw.search(/\s/);
      const kept = space === -1 ? '' : xss.parseAttr(raw.slice(space + 1, -1), (name, value) => (['target', 'rel'].includes(name.toLowerCase()) ? '' : `${name}="${value}"`));
      return `<a ${kept ? `${kept} ` : ''}target="_blank" rel="noopener noreferrer">`;
    },
  });
}

/**
 * A decrypted Message B made safe for the unlock frame (D-165 condition 3): the email allowlist, then the S-033 image rule
 * as the renderer applies it (ADR 0005 row R: a foreign <img> goes whole, an uploaded one stays), then links to new tabs.
 * The payload came from the officer's browser, so it's treated as untrusted here as everywhere.
 */
export function sanitiseUnlocked(html: string, filesOrigin?: string): string {
  return linksToNewTab(filterImages(sanitiseEmailHtml(html), (src) => isAllowedImageSrc(src, { field: false, filesOrigin })));
}

/** The frame's own policy, first in its srcdoc (D-165): images from the allowed hosts, uploads and the crest path only. */
export function frameCsp(assetOrigin: string, filesOrigin?: string): string {
  const img = [...IMAGE_HOSTS.map((h) => `https://${h}`), ...(filesOrigin ? [`${filesOrigin}/`] : []), `${assetOrigin}/email/`];
  return `default-src 'none'; img-src ${img.join(' ')}; style-src 'unsafe-inline'`;
}
