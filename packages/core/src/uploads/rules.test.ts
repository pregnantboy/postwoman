import { describe, expect, it } from 'vitest';
import { acceptFile, cleanFilename, matchesSignature } from './rules.js';
import { parseScanEvent, scanEvent, statusForScan } from './scan.js';

const ID = '0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d';

describe('acceptFile (SA-67 §4, D-164 Q-U1, Q-U2, M14)', () => {
  it('images: PNG, JPEG, GIF up to 5 MiB; the key is from the id and the type, never the name', () => {
    expect(acceptFile({ kind: 'image', filename: 'Tan Ah Kow.JPG', size: 5 * 1024 * 1024, contentType: 'image/jpeg' }, ID)).toEqual({
      ok: true,
      file: { kind: 'image', name: 'Tan Ah Kow.JPG', size: 5 * 1024 * 1024, contentType: 'image/jpeg', key: `images/${ID}.jpg` },
    });
    for (const [contentType, ext] of [['image/png', 'png'], ['image/gif', 'gif']]) {
      expect(acceptFile({ kind: 'image', filename: 'x', size: 1, contentType: contentType! }, ID)).toMatchObject({ ok: true, file: { key: `images/${ID}.${ext}` } });
    }
    for (const contentType of ['image/svg+xml', 'image/webp', 'text/html', 'toString', '']) {
      expect(acceptFile({ kind: 'image', filename: 'a.png', size: 10, contentType }), contentType).toEqual({ ok: false, fields: [{ path: 'contentType', message: 'Images can be PNG, JPEG or GIF' }] });
    }
    for (const size of [0, 5 * 1024 * 1024 + 1, 1.5, -1]) {
      expect(acceptFile({ kind: 'image', filename: 'a.png', size, contentType: 'image/png' }), String(size)).toEqual({ ok: false, fields: [{ path: 'size', message: 'Files can be up to 5 MB' }] });
    }
  });

  it('attachments: legacy list less dgn, dwf, ent, up to 50 MiB; always octet-stream; key files/<id>', () => {
    expect(acceptFile({ kind: 'attachment', filename: 'Form.PDF', size: 50 * 1024 * 1024, contentType: 'text/html' }, ID)).toEqual({
      ok: true,
      file: { kind: 'attachment', name: 'Form.PDF', size: 50 * 1024 * 1024, contentType: 'application/octet-stream', key: `files/${ID}` },
    });
    for (const filename of ['a.dgn', 'a.dwf', 'a.ent', 'a.exe', 'a.html', 'a.svg', 'pdf', '.pdf', 'a.pdf.exe']) {
      expect(acceptFile({ kind: 'attachment', filename, size: 1, contentType: '' }), filename).toMatchObject({ ok: false, fields: [{ path: 'filename' }] });
    }
    expect(acceptFile({ kind: 'attachment', filename: 'a.pdf', size: 50 * 1024 * 1024 + 1, contentType: '' })).toEqual({ ok: false, fields: [{ path: 'size', message: 'Files can be up to 50 MB' }] });
  });

  it('names: control characters dropped, separators made _, 1 to 255 characters', () => {
    expect(cleanFilename(' ../a\u0000b\u001f\\c/d.pdf ')).toBe('.._ab_c_d.pdf');
    expect(acceptFile({ kind: 'attachment', filename: ' \u0000 ', size: 1, contentType: '' })).toMatchObject({ ok: false, fields: [{ path: 'filename', message: 'File names can be 1 to 255 characters' }, { path: 'filename' }] });
    expect(acceptFile({ kind: 'attachment', filename: `${'a'.repeat(252)}.pdf`, size: 1, contentType: '' }).ok).toBe(false);
    expect(acceptFile({ kind: 'attachment', filename: `${'a'.repeat(251)}.pdf`, size: 1, contentType: '' }).ok).toBe(true);
  });
});

describe('matchesSignature (SA-67 §4, M15)', () => {
  const head = (...parts: (number[] | string)[]) => Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
  const att = (name: string) => ({ kind: 'attachment' as const, contentType: 'application/octet-stream', name });
  const img = (contentType: string) => ({ kind: 'image' as const, contentType, name: 'x' });
  const PNG = head([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const JPEG = head([0xff, 0xd8, 0xff, 0xe0]);

  it('images by the declared type', () => {
    expect(matchesSignature(img('image/png'), PNG)).toBe(true);
    expect(matchesSignature(img('image/jpeg'), JPEG)).toBe(true);
    expect(matchesSignature(img('image/gif'), head('GIF89a..'))).toBe(true);
    expect(matchesSignature(img('image/gif'), head('GIF87a..'))).toBe(true);
    expect(matchesSignature(img('image/png'), JPEG)).toBe(false);
    expect(matchesSignature(img('image/jpeg'), head('<svg onload=alert(1)>'))).toBe(false);
    expect(matchesSignature(img('image/png'), Buffer.alloc(0))).toBe(false);
  });

  it.each<[string, Buffer]>([
    ['a.pdf', head('%PDF-1.7\n')],
    ['a.docx', head([0x50, 0x4b, 0x03, 0x04, 0x14])],
    ['a.ods', head([0x50, 0x4b, 0x03, 0x04])],
    ['a.mpp', head([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
    ['a.bmp', head('BM6')],
    ['a.tif', head([0x49, 0x49, 0x2a, 0x00])],
    ['a.TIFF', head([0x4d, 0x4d, 0x00, 0x2a])],
    ['a.rtf', head('{\\rtf1\\ansi')],
    ['a.dwg', head('AC1032')],
    ['a.avi', head('RIFF\u0000\u0000\u0000\u0000AVI LIST')],
    ['a.wmv', head([0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])],
    ['a.mpg', head([0x00, 0x00, 0x01, 0xba])],
    ['a.csv', Buffer.from('name,email\nTán,a@b.sg\n', 'utf8')],
    ['a.txt', Buffer.from('é', 'utf8').subarray(0, 1)], // a 4 KiB read can end mid-character
  ])('%s matches', (name, bytes) => expect(matchesSignature(att(name), bytes)).toBe(true));

  it.each<[string, Buffer]>([
    ['a.pdf', head([0x50, 0x4b, 0x03, 0x04])],
    ['a.docx', head('%PDF-')],
    ['a.avi', head('RIFF\u0000\u0000\u0000\u0000WAVE')],
    ['a.txt', head([0x61, 0x00, 0x62])], // NUL
    ['a.csv', head([0xff, 0xfe, 0x41, 0x00])], // UTF-16
    ['a.csv', head([0x61, 0xc3, 0x28, 0x62, 0x63, 0x64])], // invalid UTF-8 mid-buffer
    ['a.exe', head('MZ')],
  ])('%s does not match', (name, bytes) => expect(matchesSignature(att(name), bytes)).toBe(false));
});

describe('scan results (D-163, infra.md §1.5 item 4)', () => {
  it('parses the GuardDuty event for every status and maps it to a file status', () => {
    expect(['NO_THREATS_FOUND', 'THREATS_FOUND', 'UNSUPPORTED', 'ACCESS_DENIED', 'FAILED'].map((r) => {
      const parsed = parseScanEvent(JSON.stringify(scanEvent('attachments', `images/${ID}.png`, r as never)));
      expect(parsed).toEqual({ bucket: 'attachments', key: `images/${ID}.png`, result: r });
      return statusForScan(parsed!.result);
    })).toEqual([null, 'infected', 'unsupported', 'scan_failed', 'scan_failed']);
  });

  it('a post-scan action failure (the tag not written) is FAILED; another GuardDuty detail-type is null', () => {
    const object = { bucketName: 'attachments', objectKey: 'files/x' };
    const failed = { source: 'aws.guardduty', 'detail-type': 'GuardDuty Malware Protection Post Scan Action Failed', detail: { s3ObjectDetails: object, postScanActions: [{ failureReason: 'MAX_TAG_LIMIT_EXCEEDED' }] } };
    expect(parseScanEvent(JSON.stringify(failed))).toEqual({ bucket: 'attachments', key: 'files/x', result: 'FAILED' });
    expect(parseScanEvent(JSON.stringify({ source: 'aws.guardduty', 'detail-type': 'GuardDuty Finding', detail: {} }))).toBeNull();
  });

  it('refuses anything else', () => {
    const ok = scanEvent('attachments', 'files/x', 'NO_THREATS_FOUND');
    for (const bad of [
      'not json',
      '{}',
      JSON.stringify({ ...ok, source: 'aws.s3' }),
      JSON.stringify({ ...ok, detail: { ...ok.detail, scanResultDetails: { scanResultStatus: 'MAYBE' } } }),
      JSON.stringify({ ...ok, detail: { ...ok.detail, s3ObjectDetails: { bucketName: 'attachments' } } }),
    ]) expect(() => parseScanEvent(bad), bad).toThrow();
  });
});
