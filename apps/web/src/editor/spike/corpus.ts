// S-031s corpora (UX-7 checklist A1, A2). Real stored bodies are not available (Q-021), so the
// stored-body corpus is legacy's own saved shape: the strings legacy's Converter.convertToHTML
// produces in its tests, plus synthetic bodies built by hand to Converter.ts's output rules.

export interface Body {
  id: string;
  corpus: 'stored' | 'word';
  source: string; // where its shape comes from
  html: string;
  /** Word fixtures: legacy's expected stored result after paste. */
  expected?: string;
}

const TEST = 'legacy/frontend/src/components/common/rich-text-editor/tests/RichTextPasting.test.ts';

// RichTextPasting.test.ts:20-81, in order: Word fixture file and legacy's stored result.
const LEGACY_PASTE: [string, string][] = [
  ['bold', '<p><b>test</b></p><p></p>'],
  ['italics', '<p><i>test</i></p><p></p>'],
  ['underline', '<p><u>test</u></p><p></p>'],
  ['strike', '<p>test</p><p></p>'],
  ['headerOne', '<h1>test</h1><p></p>'],
  ['headerTwo', '<h2>test</h2><p></p>'],
  ['headerFour', '<h4>test</h4><p></p>'],
  ['alignLeft', '<p>test</p><p></p>'],
  ['alignRight', '<p style="text-align: right;">test</p><p></p>'],
  ['alignCenter', '<p style="text-align: center;">test</p><p></p>'],
  ['alignJustify', '<p style="text-align: justify;">test</p><p></p>'],
  [
    'unorderedList',
    '<ul><li>test1<ul><li>test1.1</li><li>test1.2<ul><li>test1.2.1</li></ul></li></ul></li><li>test2<ul><li>test2.1</li><li>test2.2<ul><li>test2.2.1</li></ul></li></ul></li></ul><p></p>',
  ],
  [
    'orderedList',
    '<ol><li>test1<ol><li>test1.1</li><li>test1.2<ol><li>test1.2.1</li></ol></li></ol></li><li>test2<ol><li>test2.1</li><li>test2.2<ol><li>test2.2.1</li></ol></li></ol></li></ol><p></p>',
  ],
  ['link', '<p><a href="https://www.google.com/">test</a></p><p></p>'],
  [
    'table',
    '<p></p><table style="border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;"><tbody><tr style="border: solid 1px #b5c4ff;"><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.1</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.2</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.3</td></tr><tr style="border: solid 1px #b5c4ff;"><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.1</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.2</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.3</td></tr></tbody></table><p></p>',
  ],
  [
    'tableNestedSingleCell',
    '<p></p><table style="border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;"><tbody><tr style="border: solid 1px #b5c4ff;"><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.1</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.2</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test1.3</td></tr><tr style="border: solid 1px #b5c4ff;"><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.1</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.2</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 33.333%;">test2.3.outer test2.3.inner</td></tr></tbody></table><p></p>',
  ],
  [
    'tableNested',
    '<p></p><p>test1.1</p><p>test1.2</p><table style="border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;"><tbody><tr style="border: solid 1px #b5c4ff;"><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 50.000%;">test1.2.1</td><td style="border: solid 1px #b5c4ff; padding: 0.5rem; width: 50.000%;">test1.2.2</td></tr></tbody></table><p>test1.3</p><p>test2.1</p><p>test2.2</p><p>test2.3</p><p></p>',
  ],
  ['tableMerged', '<p></p><p>test1.1</p><p>test1.2</p><p>test1.3</p><p>test2.2</p><p>test2.3</p><p></p>'],
];

// Legacy table styles (Converter.ts:71-84, 440-448): every cell gets an equal computed width.
const TABLE = 'border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;';
const ROW = 'border: solid 1px #b5c4ff;';
const cell = (cols: number, extra = '') =>
  `border: solid 1px #b5c4ff; padding: 0.5rem; width: ${(100 / cols).toFixed(3)}%;${extra}`;
const table = (rows: string[][]) =>
  `<table style="${TABLE}"><tbody>${rows
    .map((r) => `<tr style="${ROW}">${r.map((c) => `<td style="${cell(r.length)}">${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;

const grid = Array.from({ length: 20 }, (_, r) => Array.from({ length: 20 }, (_, c) => `r${r + 1}c${c + 1}`));

// Synthetic stored bodies (checklist B19). Shapes follow Converter.convertToHTML: inline styles as
// <b>/<i>/<u> sorted by tag name with colour in <span style>, images as atomic <div> blocks with a
// trailing space, link attributes in entity order (href, target, title), no text escaping.
const SYNTHETIC: [string, string, string][] = [
  ['S01 bare text, no <p>', 'Converter.ts:826-831', 'Dear officer, your appointment is confirmed.'],
  ['S02 H3/H5/H6', 'Converter.ts:41-53, 491-502', '<h3>Section</h3><h5>Subsection</h5><h6>Small print</h6><p></p>'],
  [
    'S03 image, no link',
    'Converter.ts:228-245, 696-711; ImageControl.tsx:93',
    '<p>Our logo:</p><div><img src="https://file.go.gov.sg/postman-logo.png" height="auto" width="100%" data-link="" /> </div><p></p>',
  ],
  [
    'S04 image with click-through link',
    'Converter.ts:242-244',
    '<div><a href="https://www.gov.sg"><img src="https://file.go.gov.sg/banner.png" height="auto" width="100%" data-link="https://www.gov.sg" /></a> </div><p>Text after the image</p>',
  ],
  ['S05 &nbsp; runs from a Tab', 'Converter.ts:486-487', '<p>Name:&nbsp;&nbsp;&nbsp;&nbsp;{{name}}</p><p>NRIC:&nbsp;&nbsp;&nbsp;&nbsp;{{nric}}</p>'],
  ['S06 <br /> inside a paragraph', 'Converter.ts:271', '<p>Line one<br />Line two<br />Line three</p>'],
  ['S07 runs of empty <p>', 'RichTextPasting.test.ts:62-81', '<p>Top</p><p></p><p></p><p></p><p>Bottom</p>'],
  [
    'S08 depth-4 mixed list',
    'Converter.ts:318-388; RichTextEditor.tsx:47',
    '<ol><li>Step 1<ul><li>Bullet<ol><li>Sub-step<ul><li>Deepest</li></ul></li></ol></li></ul></li><li>Step 2</li></ol>',
  ],
  [
    'S09 colour + bold + field in one run',
    'Converter.ts:86-98, 251-264',
    '<p>Please reply by <b><span style="color: rgb(231,87,96);">{{deadline}}</span></b>.</p>',
  ],
  [
    'S10 field in href and img src',
    'xss-options.ts:83-91',
    '<p><a href="{{link}}" target="_blank">View your letter</a></p><div><img src="{{qr_code}}" height="auto" width="100%" data-link="" /> </div>',
  ],
  ['S11 20x20 table', 'Converter.ts:390-448', `<p></p>${table(grid)}<p></p>`],
  ['S12 <sup>', 'xss-options.ts:70 (allowlist only)', '<p>Fees are 10<sup>th</sup> of the 1<sup>st</sup> month.</p>'],
  ['S13 <div> wrapper with text', 'Converter.ts:42, 471', '<div>Plain text in a div</div>'],
  [
    'S14 link shapes: field in URL, mailto, title=""',
    'Converter.ts:217-235, 670-694',
    '<p><a href="https://go.gov.sg/appt/{{id}}" target="_blank" title="">Book a slot</a> or email <a href="mailto:help@agency.gov.sg" target="_blank">help@agency.gov.sg</a>.</p>',
  ],
  [
    'S15 colour + background in one span',
    'Converter.ts:86-98, 153-159',
    '<p><span style="color: rgb(255,255,255); background-color: rgb(175,63,74);">URGENT</span> notice</p>',
  ],
  [
    'S16 alignment on heading, list item, cell',
    'Converter.ts:429-449',
    `<h1 style="text-align: center;">Title</h1><ul><li style="text-align: right;">Right item</li></ul><table style="${TABLE}"><tbody><tr style="${ROW}"><td style="text-align: center; ${cell(1)}">Centred cell</td></tr></tbody></table>`,
  ],
  [
    'S17 inline attachment link',
    'controls/InlineAttachmentControl.tsx:130-135',
    '<p>Download: <a href="https://api.postman.gov.sg/v1/attachments/0b6e1c9a-2c1d-4c5e-9f3a-1d2e3f4a5b6c/form.pdf" target="_blank">form.pdf</a></p>',
  ],
  [
    'S18 th, caption, colspan (allowlist only)',
    'xss-options.ts:66-71',
    `<table style="${TABLE}"><caption>Fees</caption><tbody><tr><th>Item</th><th>Fee</th></tr><tr><td>Form</td><td>$10</td></tr><tr><td colspan="2">Waived for seniors</td></tr></tbody></table>`,
  ],
  ['S19 spaced field, raw ampersand', 'Converter.ts:271 (no escaping); xss-options.ts:14', '<p>Dear {{ name }}, Tom & Jerry say hi.</p>'],
  ['S20 ol start and type', 'xss-options.ts:46', '<ol start="4" type="a"><li>Fourth</li><li>Fifth</li></ol>'],
  ['S21 italic + underline in a heading', 'Converter.ts:251-264', '<h2><i><u>Important</u></i> update</h2>'],
  [
    'S22 fields and bold in table cells',
    'Converter.ts:390-448',
    `<p>Your details:</p>${table([['Name', '<b>{{name}}</b>'], ['Appointment', '{{date}} at {{time}}']])}<p></p>`,
  ],
  [
    'S23 fields in heading, list item, link text',
    'decorators/VariableDecorator.tsx; xss-options.ts:83-91',
    '<h2>Hello {{name}}</h2><ul><li>Ref: {{ref_no}}</li></ul><p><a href="https://go.gov.sg/{{id}}" target="_blank">Letter for {{name}}</a></p>',
  ],
];

export const storedBodies: Body[] = [
  ...LEGACY_PASTE.map(([name, html], i) => ({
    id: `L${String(i + 1).padStart(2, '0')} ${name}`,
    corpus: 'stored' as const,
    source: `${TEST}:${63 + i}`,
    html,
  })),
  ...SYNTHETIC.map(([id, source, html]) => ({ id, corpus: 'stored' as const, source, html })),
];

export const wordFixtureNames = LEGACY_PASTE.map(([name, expected]) => ({ name, expected }));
