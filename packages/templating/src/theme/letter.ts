// The citizen email's look without cheerio, so a browser bundle can use it: the body styles renderEmail inlines in its
// <head>, and letter(), the message in that look for the unlock page's sandboxed frame (S-044, UX-71 `message`).

/** renderEmail's <style> rules, byte for byte (the theme snapshots check). */
export const BODY_CSS = `    :root { color-scheme: light; supported-color-schemes: light; }
    .pw-body p { margin: 0 0 16px; }
    .pw-body > :first-child { margin-top: 0; }
    .pw-body h1, .pw-body h2, .pw-body h4 { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-weight: 700; color: #221d17; margin: 28px 0 12px; }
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
`;

/**
 * A decrypted protected message (already sanitised) as a page in the email's look: the masthead and the body card, no
 * footer (the unlock page has its own notice). For `<iframe sandbox srcdoc>`; `assetOrigin` serves the crest; `csp` is the
 * frame's own policy, the first thing in its head (D-165).
 */
export function letter(body: string, assetOrigin: string, csp: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${csp.replace(/"/g, '&quot;')}">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
${BODY_CSS}    body { margin: 0; background-color: #f6f1e7; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 16px; line-height: 24px; color: #221d17; }
    .pw-card { max-width: 600px; margin: 0 auto; background-color: #fffcf6; border: 1px solid #e2d8c6; border-radius: 6px; overflow: hidden; }
    .pw-mast { display: flex; gap: 8px; align-items: center; background-color: #f0f0f0; padding: 6px 24px; font-size: 13px; line-height: 18px; color: #333333; }
    .pw-body { padding: 32px 24px 16px; word-break: break-word; }
  </style>
</head>
<body>
  <div class="pw-card">
    <div class="pw-mast"><img src="${assetOrigin}/email/sg-crest-red-32.png" width="16" height="16" alt="">Singapore Government emails are sent from .gov.sg addresses</div>
    <div class="pw-body">
${body}
    </div>
  </div>
</body>
</html>
`;
}
