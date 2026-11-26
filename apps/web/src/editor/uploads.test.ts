// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api.js';
import { blockersFor, sectionStatus, sendReason } from '../campaigns/blockers.js';
import { fileEntry, fileFix, filesIn, imageFileId, setFilesOrigin } from './file-status.js';
import { refusal } from './upload.js';

// S-138 images and S-036 attachments in the editor (SA-67 §4, §6.1, §7; UX-72 copy).
const answers = new Map<string, () => Promise<unknown>>();
vi.mock('../api.js', async (real) => ({ ...(await real<typeof import('../api.js')>()), api: (_m: string, path: string) => answers.get(path)!() }));

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const FILES = 'http://localhost:8333/attachments';
setFilesOrigin(FILES);

describe('uploaded files in the body', () => {
  it('finds an uploaded image and an attachment link by the exact patterns, with the officer’s words for them', () => {
    const html = `<p><img src="${FILES}/images/${ID}.png" alt="Flu poster"> <a href="${location.origin}/a/${ID.replace('0f', '1f')}">clinic-map.pdf</a></p>`;
    expect(filesIn(html)).toEqual([
      { id: ID, label: 'Flu poster' },
      { id: ID.replace('0f', '1f'), label: 'clinic-map.pdf' },
    ]);
    expect(imageFileId(`${FILES}/files/${ID}`)).toBeNull(); // an attachment key is never an image (SA-67 §6)
    expect(imageFileId(`${FILES}/images/${ID}.png?x=1`)).toBeNull();
    expect(imageFileId(`https://file.go.gov.sg/images/${ID}.png`)).toBeNull();
    expect(filesIn('<p><a href="https://example.com/a/x">x</a></p>')).toEqual([]);
  });

  it('words each state as UX-72 does', () => {
    expect(fileFix('pending', 'flu-poster.png')).toBe('Wait for the virus check on flu-poster.png.');
    expect(fileFix('infected', 'flu-poster.png')).toBe('flu-poster.png has a virus. It was deleted. Remove it from the message.');
    expect(fileFix('scan_failed', 'flu-poster.png')).toBe('flu-poster.png couldn’t be checked for viruses. Remove it and upload it again.');
    expect(fileFix('unsupported', 'payslip-guide.pdf')).toBe('payslip-guide.pdf couldn’t be checked for viruses, so it can’t be used. Password-protected files can’t be checked. Remove it from the message.');
    expect(fileFix('wrong_type', 'flu-poster.png')).toBe('flu-poster.png isn’t really a PNG. Remove it and upload the real file.');
    expect(fileFix('wrong_type', 'photo.jpg')).toBe('photo.jpg isn’t really a JPEG. Remove it and upload the real file.');
    expect(fileFix('not_found', 'clinic-map.pdf')).toBe('clinic-map.pdf isn’t a file you uploaded. Remove it and upload your own copy.');
    expect(fileFix('not_found', '')).toBe('This file isn’t one you uploaded. Remove it and upload your own copy.');
    expect(fileFix('removed', 'flu-poster.png')).toBe('flu-poster.png was removed by Postman and can’t be used. Remove it from the message.'); // D-205
    expect(fileFix('ready', 'x.png')).toBeNull();
  });

  it('refuses in the browser what the api would (SA-67 §4, D-164 Q-U1, Q-U2)', () => {
    const file = (name: string, type: string, size: number) => Object.defineProperty(new File([''], name, { type }), 'size', { value: size });
    expect(refusal('image', file('flu-poster.png', 'image/png', 7.2 * 1024 * 1024))).toBe('flu-poster.png is 7.2 MB. Images can be up to 5 MB.');
    expect(refusal('image', file('flu-poster.webp', 'image/webp', 1000))).toBe('flu-poster.webp isn’t a PNG, JPEG or GIF.');
    expect(refusal('image', file('logo.svg', 'image/svg+xml', 1000))).toBe('logo.svg isn’t a PNG, JPEG or GIF.');
    expect(refusal('attachment', file('clinic-map.zip', 'application/zip', 1000))).toBe('clinic-map.zip can’t be attached. Attach a PDF, Office, image, CSV or text file.');
    expect(refusal('attachment', file('plan.dgn', '', 1000))).toBe('plan.dgn can’t be attached. Attach a PDF, Office, image, CSV or text file.');
    expect(refusal('attachment', file('site-video.wmv', 'video/x-ms-wmv', 64 * 1024 * 1024))).toBe('site-video.wmv is 64.0 MB. Attachments can be up to 50 MB.');
    expect(refusal('attachment', file('clinic-map.pdf', 'application/pdf', 50 * 1024 * 1024))).toBeNull();
    expect(refusal('image', file('flu-poster.png', 'image/png', 5 * 1024 * 1024))).toBeNull();
  });
});

describe('file blockers on the campaign page (SA-67 §7, UX-72)', () => {
  const message = { fromName: 'Ministry of Health', subject: 'Flu jab', previewText: null, replyTo: null, bodyHtml: `<p>Hi <img src="${FILES}/images/${ID}.png" alt="Flu poster"></p>` };
  const recipients = { state: { target: { type: 'import' as const }, ready: { id: 1, filename: 'f.csv', status: 'ready' as const, rowCount: 1, error: null, columns: ['recipient'], emptyCounts: {}, createdAt: '' }, pending: null, fields: [] }, review: null };

  it('an uploaded image is allowed, not flagged as from another site', () => {
    expect(blockersFor({ message, recipients, files: [{ label: 'Flu poster', status: 'ready', name: 'flu-poster.png' }] }).filter((b) => b.section === 'message')).toEqual([]);
  });
  it('Send waits for the virus check, named', () => {
    const b = blockersFor({ message, recipients, files: [{ label: 'Flu poster', status: 'pending', name: 'flu-poster.png' }] });
    expect(sectionStatus(b, 'message')).toBe('busy');
    expect(sendReason(b)).toBe('Wait for the virus check on flu-poster.png.');
  });
  it('a failed file flags Message', () => {
    const b = blockersFor({ message, recipients, files: [{ label: 'Flu poster', status: 'infected', name: 'flu-poster.png' }] });
    expect(sectionStatus(b, 'message')).toBe('fix');
    expect(sendReason(b)).toBe('Fix the flagged section first: Message.');
  });
  it('another officer’s file is named only by this officer’s own words', () => {
    const b = blockersFor({ message, recipients, files: [{ label: 'Flu poster', status: 'not_found' }] });
    expect(b.find((x) => x.section === 'message')!.text).toBe('Flu poster isn’t a file you uploaded. Remove it and upload your own copy.');
  });
});

describe('what a failed status check means (SA-67 §7)', () => {
  it('only a 404 is "not your file"; a network or server error stays pending and is asked again', async () => {
    vi.useFakeTimers();
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    answers.set(`/api/files/${id(1)}`, () => Promise.reject(new ApiError(404, { code: 'not_found', message: '' })));
    answers.set(`/api/files/${id(2)}`, () => Promise.reject(new ApiError(503, { code: 'unavailable', message: '' })));
    answers.set(`/api/files/${id(3)}`, () => Promise.reject(new TypeError('Failed to fetch')));
    for (const n of [1, 2, 3]) fileEntry(id(n));
    await vi.advanceTimersByTimeAsync(0);
    expect([1, 2, 3].map((n) => fileEntry(id(n)).status)).toEqual(['not_found', 'pending', 'pending']);
    answers.set(`/api/files/${id(2)}`, () => Promise.resolve({ id: id(2), kind: 'image', name: 'a.png', size: 1, status: 'ready', publicUrl: '' }));
    await vi.advanceTimersByTimeAsync(2_100);
    expect(fileEntry(id(2))).toMatchObject({ status: 'ready', name: 'a.png' });
    vi.useRealTimers();
  });
});
