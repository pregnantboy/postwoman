import cheerioDefault from 'cheerio';
import type { Element, Node } from 'cheerio';

// The citizen email theme (S-034, D-072, D-085, D-087): docs/rewrite/ux/redesign/envelope/email.html (A, D-136) as code.
// Structure after legacy legacy/shared/src/theme/email-theme.mustache and index.ts (preheader,
// masthead, body, footer); the look is Envelope. Server-only, on its own subpath
// (@postwoman/templating/theme), like template() (P-11).
// Email clients to check by hand, with what degrades where: the "UX-53" section of docs/rewrite/ux/redesign/envelope/README.md.

// cheerio rc.10 is CommonJS: Node's ESM loader only sees module.exports, as the default export.
const cheerio = cheerioDefault as unknown as typeof import('cheerio');

export interface EmailThemeFields {
  /** The templated subject, as stored: sanitised HTML, may hold <br /> and entities. */
  subject: string;
  /** The templated, sanitised body HTML; inserted as is. */
  body: string;
  /** The officer's preview text after template() (D-091), like the subject; shown as plain text. Blank or absent: the body's start (P-16). */
  previewText?: string | null;
  /** The officer's sender name, without " via Postman" (D-066). */
  fromName: string | null;
  unsubLink: string;
  /** Postwoman's public origin (APP_ORIGIN), where the crest image is served. */
  assetOrigin: string;
}

export interface ThemedEmail {
  /** Plain text for the SES Subject header (D-087 (2)). */
  subject: string;
  /** The inbox preview line, plain text (as in the HTML, unescaped). */
  preheader: string;
  html: string;
  text: string;
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const BLOCKS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table', 'caption', 'blockquote']);
const LINES = new Set(['li', 'tr']);

/**
 * HTML as text, entities decoded. `links`: a link reads "label (url)", paragraphs are separated by
 * a blank line and list items and line breaks start a new line (D-087 (1)). Without: one line.
 */
function textOf(html: string, links: boolean): string {
  const $ = cheerio.load(html, null, false);
  let out = '';
  const walk = (node: Node) => {
    if (node.type === 'text') {
      out += (node as unknown as { data: string }).data;
      return;
    }
    if (node.type !== 'tag') return;
    const el = node as Element;
    if (el.name === 'br') {
      out += '\n';
      return;
    }
    // The editor wraps list items in <p>; inside an item that paragraph is just its line.
    const inItem = (el.parent as Element | null)?.name === 'li';
    const block = BLOCKS.has(el.name) && !inItem ? '\n\n' : LINES.has(el.name) ? '\n' : el.name === 'td' || el.name === 'th' ? ' ' : '';
    out += block;
    if (links && el.name === 'li') out += marker(el);
    const before = out.length;
    el.children.forEach(walk);
    const href = el.name === 'a' ? el.attribs.href?.trim() : undefined;
    if (links && href && href !== out.slice(before).trim()) out += ` (${href})`;
    if (!LINES.has(el.name)) out += block; // a line starts before each item or row, not after
  };
  $.root().contents().each((_, n) => walk(n));
  if (!links) return out.replace(/\s+/g, ' ').trim();
  return out
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** HTML as one line of text, tags stripped and entities decoded: the server's "is it empty" check. */
export const plainText = (html: string) => textOf(html, false);

/** A list item's marker in the text part: "- " in a bulleted list, "3. " in a numbered one (UX-27 L1). */
function marker(li: Element): string {
  const list = li.parent as Element | null;
  if (list?.name !== 'ol') return '- ';
  const items = list.children.filter((c) => c.type === 'tag' && (c as Element).name === 'li');
  return `${Number(list.attribs.start ?? 1) + items.indexOf(li)}. `;
}

/**
 * The inbox preview line: at most the body's first 200 characters, as legacy (legacy theme/index.ts:33-43),
 * but a longer body is cut at the last space within them, so no word is split (UX-27 L3); with no space,
 * at 200. Never inside a character.
 */
function preheaderOf(body: string): string {
  const chars = Array.from(textOf(body, false));
  if (chars.length <= 200) return chars.join('');
  const head = chars.slice(0, 200);
  const space = chars[200] === ' ' ? 200 : head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).join('');
}

const FOOTER_NOTICE =
  'This email may contain confidential or legally privileged information and any unauthorised use, retention, or disclosure is prohibited. If you are not the intended recipient, please delete it and notify the sender immediately.';
const sentBy = (fromName: string | null) =>
  `Sent ${fromName?.trim() ? `by ${fromName.trim()} ` : ''}via Postman, the official tool government agencies use to email the public.`;
const BUILT_BY = 'Built by Open Government Products';
// Right after "Sent by", before the legal text; the link's padding is a 44 px tap area (UX-57, D-148).
const UNSUBSCRIBE_ASK = 'Don’t want emails like this?';
// Zero-width spacers so the masthead text doesn't follow the preheader into the inbox preview
// (legacy email-theme.mustache:125-145).
const SPACER = Array(20).fill('&#8199;&#65279;&#847;').join(' ');

/** The themed email: HTML, the text part and the plain subject. Masthead always on (D-085). */
export function renderEmail(fields: EmailThemeFields): ThemedEmail {
  const subject = textOf(fields.subject, false);
  const preheader = preheaderOf(fields.previewText && plainText(fields.previewText) ? fields.previewText : fields.body);
  const text = [textOf(fields.body, true), sentBy(fields.fromName), `${UNSUBSCRIBE_ASK} Unsubscribe: ${fields.unsubLink}`, FOOTER_NOTICE, BUILT_BY].join('\n\n');
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escape(subject)}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <style>td, th, div, p, a, h1, h2, h4, li { font-family: Arial, sans-serif !important; }</style>
  <![endif]-->
  <style>
    :root { color-scheme: light; supported-color-schemes: light; }
    .pw-body p { margin: 0 0 16px; }
    .pw-body > :first-child { margin-top: 0; }
    .pw-body h1, .pw-body h2, .pw-body h4 { font-family: Fraunces, Georgia, 'Times New Roman', serif; font-weight: 600; color: #221d17; margin: 28px 0 12px; }
    .pw-body h1 { font-size: 28px; line-height: 34px; }
    .pw-body h2 { font-size: 23px; line-height: 30px; }
    .pw-body h4 { font-size: 19px; line-height: 26px; }
    .pw-body ul, .pw-body ol { margin: 0 0 16px; padding-left: 24px; }
    .pw-body li { margin: 0 0 4px; }
    .pw-body li p, .pw-body td p, .pw-body th p { margin: 0; }
    .pw-body a { color: #1f2f5c; text-decoration: underline; }
    .pw-body img { max-width: 100%; height: auto; }
    .pw-body table { border-collapse: collapse; max-width: 100%; margin: 0 0 16px; }
    .pw-body td, .pw-body th, .pw-body tr, .pw-body table { border-color: #e2d8c6 !important; }
    .pw-body td, .pw-body th { border: 1px solid #e2d8c6; padding: 6px 10px; vertical-align: top; text-align: left; }
    .pw-body th { background-color: #efe8da; font-weight: 600; }
  </style>
</head>
<body style="margin: 0; padding: 0; word-spacing: normal; background-color: #f6f1e7;">
  <table role="presentation" style="mso-hide: all; display: none; max-height: 0; overflow: hidden;"><tr><td>
    <div style="display: none; max-height: 0; overflow: hidden;">${escape(preheader)}</div>
  </td></tr></table>
  <div style="display: none; max-height: 0; overflow: hidden;">${SPACER}</div>
  <div role="article" aria-roledescription="email" aria-label="${escape(subject)}" lang="en"
    style="background-color: #f6f1e7; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 16px; line-height: 24px; color: #221d17;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f6f1e7;" bgcolor="#f6f1e7">
      <tr>
        <td align="center" style="padding: 24px 8px;">
          <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
          <div style="max-width: 600px; margin: 0 auto;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
              style="background-color: #fffcf6; border: 1px solid #e2d8c6; border-radius: 6px; border-collapse: separate; overflow: hidden;" bgcolor="#fffcf6">
              <tr>
                <td style="background-color: #f0f0f0; border-radius: 6px 6px 0 0; padding: 6px 24px; font-size: 13px; line-height: 18px; color: #333333;" bgcolor="#f0f0f0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                    <td style="padding-right: 8px; vertical-align: middle;" valign="middle"><img src="${escape(fields.assetOrigin)}/email/sg-crest-red-32.png" width="16" height="16" alt="" style="display: block; width: 16px; height: 16px; border: 0;"></td>
                    <td style="vertical-align: middle; font-size: 13px; line-height: 18px; color: #333333;" valign="middle">Singapore Government emails are sent from .gov.sg addresses</td>
                  </tr></table>
                </td>
              </tr>
              <tr>
                <td class="pw-body" style="padding: 32px 24px 16px; font-size: 16px; line-height: 24px; color: #221d17; word-break: break-word;">
${fields.body}
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="padding: 24px 24px 8px; font-size: 13px; line-height: 20px; color: #645a4c; text-align: center;">
                  <p style="margin: 0 0 12px;">${escape(sentBy(fields.fromName))}</p>
                  <p style="margin: 0 0 12px;">${UNSUBSCRIBE_ASK} <a href="${escape(fields.unsubLink)}" style="display: inline-block; padding: 12px 4px; margin: -12px 0; color: #1f2f5c; text-decoration: underline; font-weight: 600;">Unsubscribe</a></p>
                  <p style="margin: 0 0 12px;">${FOOTER_NOTICE}</p>
                  <p style="margin: 0;">${BUILT_BY}</p>
                </td>
              </tr>
            </table>
          </div>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </div>
</body>
</html>
`;
  return { subject, preheader, html, text };
}
