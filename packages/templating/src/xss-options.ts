import xssDefault, { type ICSSFilter, type IFilterXSSOptions } from 'xss';

// xss is CommonJS: Node's ESM loader only sees module.exports, as the default export.
export const xss = xssDefault as unknown as typeof import('xss');
const { getDefaultCSSWhiteList, safeAttrValue } = xss;

// Port of legacy/shared/src/templating/xss-options.ts (XSS_EMAIL_OPTION), pinned to xss@1.0.13
// as legacy. Two changes: D-048 allows colspan/rowspan on th as well as td, so merged header cells
// survive save (legacy :68-69 had none on th); and a style declaration with url( is dropped
// (D-068; legacy kept e.g. background:url(...), which loads remote content). The api applies
// this on save and the editor's property test runs against it, so there is one allowlist.
// A whole-value {{field}}, or {{field|fallback}} (S-038) so a save keeps it for the D-160 blocker; the
// fallback can't hold a quote, < >, backtick or brace, so the kept value can't leave its attribute.
export const KEYWORD_REGEX = /^{{\s*?\w+\s*?(\|[^{}"'<>`]*)?}}$/;
const isCid = (url: string) => url.startsWith('cid:');
const DEFAULT_EMAIL_ATTRS = ['style'];

export const XSS_EMAIL_OPTION: IFilterXSSOptions = {
  whiteList: {
    span: DEFAULT_EMAIL_ATTRS,
    b: DEFAULT_EMAIL_ATTRS,
    strong: DEFAULT_EMAIL_ATTRS,
    i: DEFAULT_EMAIL_ATTRS,
    em: DEFAULT_EMAIL_ATTRS,
    u: DEFAULT_EMAIL_ATTRS,
    ins: DEFAULT_EMAIL_ATTRS,
    br: DEFAULT_EMAIL_ATTRS,
    p: DEFAULT_EMAIL_ATTRS,
    ul: DEFAULT_EMAIL_ATTRS,
    ol: ['start', 'type', ...DEFAULT_EMAIL_ATTRS],
    li: DEFAULT_EMAIL_ATTRS,
    h1: DEFAULT_EMAIL_ATTRS,
    h2: DEFAULT_EMAIL_ATTRS,
    h3: DEFAULT_EMAIL_ATTRS,
    h4: DEFAULT_EMAIL_ATTRS,
    h5: DEFAULT_EMAIL_ATTRS,
    h6: DEFAULT_EMAIL_ATTRS,
    a: ['href', 'title', 'target', ...DEFAULT_EMAIL_ATTRS],
    img: ['src', 'alt', 'title', 'width', 'height', 'data-link', ...DEFAULT_EMAIL_ATTRS],
    div: [],
    tbody: [],
    table: DEFAULT_EMAIL_ATTRS,
    tr: DEFAULT_EMAIL_ATTRS,
    td: ['colspan', 'rowspan', ...DEFAULT_EMAIL_ATTRS],
    th: ['colspan', 'rowspan', ...DEFAULT_EMAIL_ATTRS], // D-048
    sup: DEFAULT_EMAIL_ATTRS,
    caption: DEFAULT_EMAIL_ATTRS,
    mark: [],
  },
  safeAttrValue: (tag: string, name: string, value: string, cssFilter: ICSSFilter): string => {
    // Keywords stay as written in links and image sources, e.g. <a href="{{protectedlink}}">.
    if (tag === 'a' && name === 'href' && KEYWORD_REGEX.test(value)) return value;
    if (tag === 'img' && name === 'src' && KEYWORD_REGEX.test(value)) return value;
    // Content-id images, e.g. <img src="cid:attachment">.
    if (tag === 'img' && name === 'src' && isCid(value)) return value;
    return safeAttrValue(tag, name, value, cssFilter);
  },
  stripIgnoreTag: true,
  css: {
    whiteList: { ...getDefaultCSSWhiteList(), 'white-space': true },
    onAttr: (_name: string, value: string) => (/url\s*\(/i.test(value) ? '' : undefined),
  },
};

/** The email allowlist on its own, for the unlock page's decrypted message (SA-66 §6.3), without the template client. */
export const sanitiseEmailHtml = (html: string) => xss.filterXSS(html, XSS_EMAIL_OPTION);
