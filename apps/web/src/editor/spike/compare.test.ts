// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { compare } from './compare.js';

// The classifier must catch each meaning-changing loss in UX-7 checklist B, and must not fire on
// cosmetic differences (C1, C2, C5).
const cls = (before: string, after: string) => compare(before, after);

describe('compare', () => {
  it.each([
    ['text', '<p>Pay by Friday</p>', '<p>Pay by</p>', 'B1'],
    ['line break lost', '<p>a<br>b</p>', '<p>a b</p>', 'B2'],
    ['bold lost', '<p><b>Friday</b></p>', '<p>Friday</p>', 'B3'],
    ['heading became text', '<h2>Notice</h2>', '<p>Notice</p>', 'B6'],
    ['list item un-nested', '<ul><li>a<ul><li>b</li></ul></li></ul>', '<ul><li>a</li><li>b</li></ul>', 'B8'],
    ['ol start lost', '<ol start="4"><li>a</li></ol>', '<ol><li>a</li></ol>', 'B8'],
    ['href changed', '<p><a href="{{link}}">x</a></p>', '<p><a href="http://{{link}}">x</a></p>', 'B10'],
    ['image link lost', '<a href="https://a.sg"><img src="https://b.sg/i.png"></a>', '<img src="https://b.sg/i.png">', 'B14'],
    ['table cell lost', '<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>', '<table><tbody><tr><td>a b</td></tr></tbody></table>', 'B17'],
    ['field lost from href', '<a href="https://x.sg/{{id}}">x</a>', '<a href="https://x.sg/">x</a>', 'B13'],
  ])('%s is meaning-changing', (_name, before, after, item) => {
    const result = cls(before, after);
    expect(result.cls).toBe('meaning-changing');
    expect(result.diffs.map((d) => d.item)).toContain(item);
  });

  it.each([
    ['tag synonyms and <p> in <li>', '<ul><li><b>a</b></li></ul>', '<ul><li><p><strong>a</strong></p></li></ul>'],
    ['style spacing and attribute order', '<p style="color:rgb(1,2,3);text-align:right">a</p>', '<p style="text-align: right; color: rgb(1, 2, 3)">a</p>'],
  ])('%s is identical', (_name, before, after) => {
    expect(cls(before, after).cls).toBe('identical');
  });

  it.each([
    ['colour lost', '<p><span style="color: red">a</span></p>', '<p>a</p>', 'B4'],
    ['heading level changed', '<h4>a</h4>', '<h2>a</h2>', 'B6'],
    ['alignment lost', '<p style="text-align: center">a</p>', '<p>a</p>', 'B7'],
    ['spaced field name', '<p>Hi {{ name }}</p>', '<p>Hi {{name}}</p>', 'B13'],
    ['div became p', '<div>a</div>', '<p>a</p>', 'A4'],
  ])('%s is cosmetic', (_name, before, after, item) => {
    const result = cls(before, after);
    expect(result.cls).toBe('cosmetic');
    expect(result.diffs.map((d) => d.item)).toContain(item);
  });
});
