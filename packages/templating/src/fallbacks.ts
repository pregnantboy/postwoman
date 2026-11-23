import { KEYWORD_REGEX, xss } from './xss-options.js';

export interface AttributeFallback {
  /** As written, "|x". */
  fallback: string;
  place: 'link' | 'image';
  /** The link's text or the image's alt text, as the officer reads it ('' if none). */
  label: string;
}

const attrsOf = (tag: string) => {
  const attrs: Record<string, string> = {};
  const space = tag.search(/\s/);
  if (space !== -1) xss.parseAttr(tag.slice(space + 1, -1), (name, value) => ((attrs[name.toLowerCase()] ??= value), ''));
  return attrs;
};
// What the editor's HTML holds (xss leaves named entities as they are; friendlyAttrValue decodes numeric ones).
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) => xss.friendlyAttrValue(s).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n: string) => NAMED[n]!);
const fallbackIn = (value: string | undefined) => {
  const bar = value === undefined ? undefined : KEYWORD_REGEX.exec(value)?.[1];
  return bar === undefined ? undefined : `|${decode(bar.slice(1)).trim()}`;
};
const plain = (html: string) => decode(xss.filterXSS(html, { whiteList: {}, stripIgnoreTag: true })).replace(/\s+/g, ' ').trim();

/**
 * The first {{field|fallback}} in a link address or image source, with where and its label (D-160 (2)).
 * Fallbacks work in text only (S-038), so this is a blocker, never a silent strip on save. Null if none.
 */
export function attributeFallback(html: string): AttributeFallback | null {
  let found = null as AttributeFallback | null;
  let link = null as { fallback: string; start: number } | null;
  xss.filterXSS(html, {
    onTag: (tag, raw, { isClosing, sourcePosition = 0 }) => {
      if (found) return undefined;
      if (isClosing) {
        if (tag === 'a' && link) found = { fallback: link.fallback, place: 'link', label: plain(html.slice(link.start, sourcePosition)) };
        return undefined;
      }
      const attrs = attrsOf(raw);
      const image = tag === 'img' ? fallbackIn(attrs.src) : undefined;
      if (image !== undefined) found = { fallback: image, place: 'image', label: plain(attrs.alt ?? '') };
      const href = tag === 'a' && !link ? fallbackIn(attrs.href) : undefined;
      if (href !== undefined) link = { fallback: href, start: sourcePosition + raw.length };
      return undefined;
    },
  });
  // An <a> never closed runs to the end.
  return found ?? (link && { fallback: link.fallback, place: 'link', label: plain(html.slice(link.start)) });
}
