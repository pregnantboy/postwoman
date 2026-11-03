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

  it('with preview text (HTML snapshot)', async () => {
    await expect(renderEmail(fields({ previewText: emailRenderer.template('Your jab is ready, {{name}}', row) })).html).toMatchFileSnapshot(
      './__snapshots__/flu-row-2-preview-text.html',
    );
  });

  it('text part: body as text with links as "label (url)", then the footer (D-087 (1))', () => {
    expect(renderEmail(fields()).text).toBe(
      [
        'Dear Tan Ah Kow,',
        'Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.',
        'What to bring',
        '- Your NRIC\n- Your appointment letter (this email is enough)',
        'To change your appointment, visit HealthHub (https://www.healthhub.sg) or call 6123 4567.',
        'Ministry of Health',
        'Sent by Ministry of Health via Postman, the official tool government agencies use to email the public.',
        'Don’t want emails like this? Unsubscribe: http://localhost:3000/unsubscribe/test',
        'This email may contain confidential or legally privileged information and any unauthorised use, retention, or disclosure is prohibited. If you are not the intended recipient, please delete it and notify the sender immediately.',
        'Built by Open Government Products',
      ].join('\n\n'),
    );
  });

  it('text part snapshot (open __snapshots__/flu-row-2.txt)', async () => {
    await expect(renderEmail(fields()).text).toMatchFileSnapshot('./__snapshots__/flu-row-2.txt');
  });

  it('text part: numbered lists count from their start (UX-27 L1)', () => {
    const { text } = renderEmail(fields({ body: '<ol><li><p>One</p></li><li><p>Two</p></li></ol><ol start="4"><li>Four</li></ol>' }));
    expect(text.startsWith('1. One\n2. Two\n\n4. Four\n\nSent by')).toBe(true);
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

  const preheader = (body: string) => /<div style="display: none; max-height: 0; overflow: hidden;">([^<]*)<\/div>/.exec(renderEmail(fields({ body })).html)![1]!;
  it('preheader: the body as text, decoded and escaped once, cut at the last space within 200 characters (D-087 (3), UX-27 L3)', () => {
    const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' '); // 409 characters
    const pre = preheader(`<p>Tom &amp; Jerry</p><p>${words}</p>`);
    expect(pre.startsWith('Tom &amp; Jerry word0 word1')).toBe(true);
    const shown = pre.replace(/&amp;/g, '&');
    expect(Array.from(shown).length).toBeLessThanOrEqual(200);
    expect(`Tom & Jerry ${words}`.startsWith(`${shown} `)).toBe(true); // ends on a whole word
    expect(preheader('<p>Short &amp; sweet.</p>')).toBe('Short &amp; sweet.');
  });

  it("preheader: the officer's preview text when given, escaped once; blank falls back to the body (P-16)", () => {
    const pre = (previewText: string | null) =>
      /<div style="display: none; max-height: 0; overflow: hidden;">([^<]*)<\/div>/.exec(renderEmail(fields({ previewText })).html)![1]!;
    // As template() returns it (sanitised, entities escaped), like the subject; shown as plain text, escaped once.
    expect(pre(emailRenderer.template('Your jab is ready, {{name}} & co <3', row))).toBe('Your jab is ready, Tan Ah Kow &amp; co &lt;3');
    expect(pre('   ')).toBe(pre(null));
    expect(pre('<b></b>')).toBe(pre(null)); // only empty fields, say: nothing to show, so the body's start
    expect(pre(null).startsWith('Dear Tan Ah Kow')).toBe(true);
  });

  it('preheader: with no space to cut at, 200 characters, never inside one', () => {
    const shown = preheader(`<p>${'🏥'.repeat(250)}</p>`);
    expect(Array.from(shown)).toHaveLength(200);
    expect(shown).not.toContain('\uFFFD');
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

  it('a stored editor table keeps its HTML; the theme warms its inline blue borders where <style> is kept (D-136, D-133 (7))', () => {
    const table = '<table style="border: solid 1px #b5c4ff; border-collapse: collapse;"><tbody><tr style="border: solid 1px #b5c4ff;"><th style="border: solid 1px #b5c4ff; padding: 0.5rem;"><p>Day</p></th></tr></tbody></table>';
    const body = emailRenderer.template(table, row);
    const { html } = renderEmail(fields({ body }));
    expect(body).toContain('#b5c4ff');
    expect(html).toContain(body);
    expect(html).toContain('.pw-body td, .pw-body th, .pw-body tr, .pw-body table { border-color: #e2d8c6 !important; }');
    expect(html).toContain('.pw-body th { background-color: #efe8da; font-weight: 600; }');
    expect(html).toContain('.pw-body li p, .pw-body td p, .pw-body th p { margin: 0; }');
  });

  it('no sender name: "Sent via Postman"', () => {
    expect(renderEmail(fields({ fromName: ' ' })).text).toContain('Sent via Postman, the official tool');
  });
});
