import { describe, expect, it } from 'vitest';
import { emailRenderer } from '../template.js';
import { renderEmail } from './index.js';

// S-034 / D-087. The snapshot is the email itself: open __snapshots__/flu-row-2.html in a browser.
const stored = {
  subject: 'Your free flu jab is ready, {{name}}',
  body:
    '<p><strong>Dear {{name}},</strong></p><p>Your free flu jab is ready. Your appointment is at <strong>{{clinic}}</strong> on <strong>{{appt}}</strong>.</p>' +
    '<h2>What to bring</h2><ul><li><p>Your NRIC</p></li><li><p>Your appointment letter (this email is enough)</p></li></ul>' +
    '<p>To change your appointment, visit <a href="https://www.healthhub.sg" target="_blank">HealthHub</a> or call 6123 4567.</p><p>Ministry of Health</p>',
};
const row = { recipient: 'tan.ah.kow@example.com', name: 'Tan Ah Kow', clinic: 'Bukit Batok Polyclinic', appt: '24 Oct 2026, 10:00 am' };
const fields = (over: Partial<Parameters<typeof renderEmail>[0]> = {}) => ({
  subject: emailRenderer.template(stored.subject, row),
  body: emailRenderer.template(stored.body, row),
  fromName: 'Ministry of Health',
  unsubLink: 'http://localhost:3000/unsubscribe/test',
  assetOrigin: 'http://localhost:3000',
  ...over,
});

describe('renderEmail (S-034)', () => {
  it('renders the mockup with the templated body (HTML snapshot)', async () => {
    const { html, subject } = renderEmail(fields());
    expect(subject).toBe('Your free flu jab is ready, Tan Ah Kow');
    await expect(html).toMatchFileSnapshot('./__snapshots__/flu-row-2.html');
  });

  it('text part: body as text with links as "label (url)", then the footer (D-087 (1))', () => {
    expect(renderEmail(fields()).text).toBe(
      [
        'Dear Tan Ah Kow,',
        'Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.',
        'What to bring',
        'Your NRIC\nYour appointment letter (this email is enough)',
        'To change your appointment, visit HealthHub (https://www.healthhub.sg) or call 6123 4567.',
        'Ministry of Health',
        'Sent by Ministry of Health via Postman, the official tool government agencies use to email the public.',
        'This email may contain confidential or legally privileged information and any unauthorised use, retention, or disclosure is prohibited. If you are not the intended recipient, please delete it and notify the sender immediately.',
        'Unsubscribe: http://localhost:3000/unsubscribe/test',
        'Built by Open Government Products',
      ].join('\n\n'),
    );
  });

  it('text part: line breaks start a line; a link whose label is its URL is not repeated', () => {
    const { text } = renderEmail(fields({ body: '<p>a<br />b</p><p><a href="https://go.gov.sg/x">https://go.gov.sg/x</a></p>' }));
    expect(text.startsWith('a\nb\n\nhttps://go.gov.sg/x\n\nSent by')).toBe(true);
  });

  it('subject: tags stripped, entities decoded, whitespace collapsed, escaped once (D-087 (2))', () => {
    const { subject, html } = renderEmail(fields({ subject: 'Flu &amp; you<br />  <b>now</b> &lt;3' }));
    expect(subject).toBe('Flu & you now <3');
    expect(html).toContain('<title>Flu &amp; you now &lt;3</title>');
    expect(html).toContain('aria-label="Flu &amp; you now &lt;3"');
  });

  it('preheader: first 200 characters of the body as text, decoded, cut between characters, escaped once (D-087 (3))', () => {
    const body = `<p>Tom &amp; Jerry</p><p>${'🏥'.repeat(250)}</p>`;
    const pre = /<div style="display: none; max-height: 0; overflow: hidden;">([^<]*)<\/div>/.exec(renderEmail(fields({ body })).html)![1]!;
    expect(pre.startsWith('Tom &amp; Jerry 🏥')).toBe(true);
    const shown = pre.replace(/&amp;/g, '&');
    expect(Array.from(shown)).toHaveLength(200);
    expect(shown).not.toContain('�');
  });

  it('escapes everything but the body; the body goes in as is', () => {
    const { html } = renderEmail(
      fields({ fromName: '<img src=x onerror=alert(1)>', unsubLink: 'https://x.test/u?a="b"', assetOrigin: 'https://pw.gov.sg', body: '<p class="keep">body</p>' }),
    );
    expect(html).toContain('Sent by &lt;img src=x onerror=alert(1)&gt; via Postman');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('href="https://x.test/u?a=&quot;b&quot;"');
    expect(html).toContain('<p class="keep">body</p>');
  });

  it('masthead always on: crest from Postwoman\'s origin, decorative; article labelled by the subject (accessibility.md §3)', () => {
    const { html } = renderEmail(fields({ assetOrigin: 'https://pw.postman.gov.sg' }));
    expect(html).toContain('<img src="https://pw.postman.gov.sg/email/sg-crest-red-32.png" width="16" height="16" alt=""');
    expect(html).toContain('Singapore Government emails are sent from .gov.sg addresses');
    expect(html).toContain('role="article" aria-roledescription="email" aria-label="Your free flu jab is ready, Tan Ah Kow" lang="en"');
    // No third-party hosts (D-085): every src and href is Postwoman's or the officer's own link.
    const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1]!).host);
    expect(new Set(urls)).toEqual(new Set(['pw.postman.gov.sg', 'www.healthhub.sg', 'localhost:3000']));
  });

  it('no sender name: "Sent via Postman"', () => {
    expect(renderEmail(fields({ fromName: ' ' })).text).toContain('Sent via Postman, the official tool');
  });
});
