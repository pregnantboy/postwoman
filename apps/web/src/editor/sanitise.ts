import { filterXSS, getDefaultCSSWhiteList, safeAttrValue, type ICSSFilter } from 'xss';

// Test-only copy of legacy XSS_EMAIL_OPTION (legacy/shared/src/templating/xss-options.ts:14,
// 29-31, 33-108) with the same pinned xss@1.0.13. The real port belongs to packages/templating.
const KEYWORD_REGEX = /^{{\s*?\w+\s*?}}$/;
const ATTRS = ['style'];

const XSS_EMAIL_OPTION = {
  whiteList: {
    span: ATTRS, b: ATTRS, strong: ATTRS, i: ATTRS, em: ATTRS, u: ATTRS, ins: ATTRS, br: ATTRS, p: ATTRS,
    ul: ATTRS, ol: ['start', 'type', ...ATTRS], li: ATTRS,
    h1: ATTRS, h2: ATTRS, h3: ATTRS, h4: ATTRS, h5: ATTRS, h6: ATTRS,
    a: ['href', 'title', 'target', ...ATTRS],
    img: ['src', 'alt', 'title', 'width', 'height', 'data-link', ...ATTRS],
    div: [], tbody: [], table: ATTRS, tr: ATTRS, td: ['colspan', 'rowspan', ...ATTRS],
    // D-048: spans on th too, so merged header cells survive save (legacy xss-options.ts:68-69 had none).
    th: ['colspan', 'rowspan', ...ATTRS],
    sup: ATTRS, caption: ATTRS, mark: [],
  },
  safeAttrValue: (tag: string, name: string, value: string, cssFilter: ICSSFilter): string => {
    if (tag === 'a' && name === 'href' && KEYWORD_REGEX.test(value)) return value;
    if (tag === 'img' && name === 'src' && KEYWORD_REGEX.test(value)) return value;
    if (tag === 'img' && name === 'src' && value.startsWith('cid:')) return value;
    return safeAttrValue(tag, name, value, cssFilter);
  },
  stripIgnoreTag: true,
  css: { whiteList: { ...getDefaultCSSWhiteList(), 'white-space': true } },
};

export const sanitise = (html: string): string => filterXSS(html, XSS_EMAIL_OPTION);
