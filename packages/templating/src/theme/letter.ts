// The citizen email's body styles, which renderEmail inlines in its <head>.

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
