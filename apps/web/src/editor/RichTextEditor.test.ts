import { describe, expect, it } from 'vitest';
import { IMAGE_HOSTS_RULE } from '@postwoman/contracts';
import { imageSrcError, linkHref } from './RichTextEditor.js';

describe('linkHref (legacy RichTextEditor.tsx:104-123)', () => {
  it('keeps field-only, http(s) and mailto links as typed', () => {
    for (const url of ['{{link}}', '{{ link }}', '{{form_url|https://go.gov.sg/x}}', 'https://go.gov.sg/{{id}}', 'http://a.sg', 'mailto:a@b.gov.sg']) expect(linkHref(url)).toBe(url);
  });
  it('adds https:// to a bare address', () => {
    expect(linkHref(' www.gov.sg ')).toBe('https://www.gov.sg');
    expect(linkHref('{{base}}/path')).toBe('https://{{base}}/path');
  });
});

describe('imageSrcError (the S-033 rule, contracts isAllowedImageSrc)', () => {
  it('accepts https on an allowed host and a field-only source', () => {
    for (const src of ['https://file.go.gov.sg/a.png', ' https://api.postman.gov.sg/x.png ', '{{img}}']) expect(imageSrcError(src)).toBeNull();
  });
  it('names a foreign host with the list sentence', () => {
    for (const src of ['https://evil.sg/a.png', 'https://file.go.gov.sg.evil.sg/a.png', 'http://evil.sg/a.png', 'https://localhost:4000/x.png']) {
      expect(imageSrcError(src)).toBe(`This image is on ${new URL(src).host}. ${IMAGE_HOSTS_RULE}`);
    }
  });
  it('asks for a full https address for http on an allowed host, data:, and partial addresses', () => {
    for (const src of ['http://file.go.gov.sg/a.png', 'data:image/png;base64,AA', 'file.go.gov.sg/a.png', '//file.go.gov.sg/a.png', '/a.png']) {
      expect(imageSrcError(src)).toBe('Enter the full image address, starting with https://.');
    }
  });
});
