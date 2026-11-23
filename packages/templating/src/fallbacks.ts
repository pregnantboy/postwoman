import { KEYWORD_REGEX, xss } from './xss-options.js';

/**
 * The first {{field|fallback}} in a link address or image source, as "|fallback", and where (D-160 (2)).
 * Fallbacks work in text only (S-038), so this is a blocker, never a silent strip on save. Null if none.
 */
export function attributeFallback(html: string): { fallback: string; place: 'link' | 'image' } | null {
  let found: { fallback: string; place: 'link' | 'image' } | null = null;
  xss.filterXSS(html, {
    onTagAttr: (tag, name, value) => {
      const place = tag === 'a' && name === 'href' ? 'link' : tag === 'img' && name === 'src' ? 'image' : null;
      const bar = KEYWORD_REGEX.exec(value)?.[1];
      if (place && bar !== undefined) found ??= { fallback: `|${bar.slice(1).trim()}`, place };
      return undefined;
    },
  });
  return found;
}
