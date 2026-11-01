import { xss } from './xss-options.js';

// S-033 (SA-47 §4, ADR 0005): reads <img src> from sanitised HTML with xss's own parser, decoded as the
// browser reads it (entities, trimmed), never with a regex (I4). img src is the only way a body loads a
// remote resource (SA-47 §2); a tag or attribute that loads a URL added to XSS_EMAIL_OPTION must be
// checked here too (I6).

// Every src, since the sanitiser keeps a repeated one and clients differ on which wins (SA-48); none is ''.
const srcsOf = (tag: string) => {
  const space = tag.search(/\s/);
  const srcs: string[] = [];
  if (space !== -1) {
    xss.parseAttr(tag.slice(space + 1, -1), (name, value) => {
      if (name.toLowerCase() === 'src') srcs.push(xss.friendlyAttrValue(value).trim());
      return '';
    });
  }
  return srcs.length ? srcs : [''];
};

/** The HTML with each <img> where `keep` refuses any of its srcs removed whole; everything else byte for byte. */
export function filterImages(html: string, keep: (src: string) => boolean): string {
  return xss.filterXSS(html, {
    allowCommentTag: true,
    escapeHtml: (s) => s,
    onTag: (tag, raw, { isClosing }) => (tag === 'img' && !isClosing && !srcsOf(raw).map(keep).every(Boolean) ? '' : raw),
  });
}

/** Every <img> src in the HTML (each one, if an <img> repeats it), as the browser reads it ('' for none). */
export function imageSrcs(html: string): string[] {
  const out: string[] = [];
  filterImages(html, (src) => {
    out.push(src);
    return true;
  });
  return out;
}
