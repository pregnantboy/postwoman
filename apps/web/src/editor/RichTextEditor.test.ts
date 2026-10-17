import { describe, expect, it } from 'vitest';
import { imageSrcError, linkHref } from './RichTextEditor.js';

describe('linkHref (legacy RichTextEditor.tsx:104-123)', () => {
  it('keeps field-only, http(s) and mailto links as typed', () => {
    for (const url of ['{{link}}', '{{ link }}', 'https://go.gov.sg/{{id}}', 'http://a.sg', 'mailto:a@b.gov.sg']) expect(linkHref(url)).toBe(url);
  });
  it('adds https:// to a bare address', () => {
    expect(linkHref(' www.gov.sg ')).toBe('https://www.gov.sg');
    expect(linkHref('{{base}}/path')).toBe('https://{{base}}/path');
  });
});

describe('imageSrcError (legacy utils/image.ts)', () => {
  const hosts = ['file.go.gov.sg', 'localhost:4000'];
  it('accepts allowed hosts (with port) and field-only sources', () => {
    for (const src of ['https://file.go.gov.sg/a.png', 'http://localhost:4000/x.png', '{{img}}']) expect(imageSrcError(src, hosts)).toBeNull();
  });
  it('rejects other hosts, other schemes and partial URLs', () => {
    for (const src of ['https://evil.sg/a.png', 'https://file.go.gov.sg.evil.sg/a.png', 'http://localhost/x.png', 'data:image/png;base64,AA', 'file.go.gov.sg/a.png']) {
      expect(imageSrcError(src, hosts)).not.toBeNull();
    }
  });
});
