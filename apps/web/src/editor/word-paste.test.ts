// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanWordHtml } from './word-paste.js';

const fixture = (name: string) => readFileSync(resolve('apps/web/src/editor/spike/fixtures/word', `${name}.txt`), 'utf8');
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('cleanWordHtml', () => {
  it('keeps alignment, drops Word styles and classes', () => {
    const html = squash(cleanWordHtml(fixture('alignRight')));
    expect(html).toContain('<p style="text-align: right;">test</p>');
    expect(html).not.toMatch(/class=|mso-|<span|<o:p/);
  });

  it('turns mso-list paragraphs into nested lists without the bullet characters', () => {
    const html = squash(cleanWordHtml(fixture('orderedList')));
    expect(html).toMatch(/^<ol><li>test1 ?<ol><li>test1\.1 ?<\/li><li>test1\.2 ?<ol><li>test1\.2\.1/);
  });

  // The fixture has 5 cells: test1.1 spans two rows. Legacy flattened it to paragraphs (D-039).
  it('keeps a merged-cell table as a table with every cell', () => {
    const html = cleanWordHtml(fixture('tableMerged'));
    for (const text of ['test1.1', 'test1.2', 'test1.3', 'test2.2', 'test2.3']) expect(html).toContain(text);
    expect(html).toContain('rowspan="2"');
  });
});
