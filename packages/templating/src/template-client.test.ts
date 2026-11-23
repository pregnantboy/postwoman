import { describe, expect, it } from 'vitest';
import { emailTemplateClient as client, TemplateError } from './index.js';

describe('email sanitiser (legacy XSS_EMAIL_OPTION + D-048)', () => {
  it.each([
    ['<p>hi</p><script>alert(1)</script>', '<p>hi</p>alert(1)'], // the tag goes, its text stays inert (legacy stripIgnoreTag)
    ['<img src="x" onerror="alert(1)">', '<img src>'],
    ['<a href="javascript:alert(1)">x</a>', '<a href>x</a>'],
    ['<p style="background:url(http://evil)">x</p>', '<p style>x</p>'],
    ['<p style="color:red;background-image:URL (x)">x</p>', '<p style="color:red;">x</p>'],
    ['<p style="width:expression(alert(1))">x</p>', '<p style>x</p>'],
    ['<iframe src="https://evil"></iframe>ok', 'ok'],
  ])('removes %s', (input, out) => {
    expect(client.filterXSS(input)).toBe(out);
  });

  it('keeps editor output: merged th/td spans, keyword links, cid images, white-space', () => {
    const html =
      '<table><tbody><tr><th colspan="2">Head</th></tr><tr><td rowspan="2" style="white-space:pre-wrap;">a</td><td>b</td></tr></tbody></table>' +
      '<p><a href="{{link}}" target="_blank">go</a> <img src="cid:logo"> <img src="{{ img }}"></p>';
    expect(client.filterXSS(html)).toBe(html);
  });

  it('subject: new lines become <br />, then sanitised (legacy replaceNewLinesAndSanitize)', () => {
    expect(client.replaceNewLinesAndSanitize('Hi\r\nthere<b>!</b><script>x</script>')).toBe('Hi<br />there<b>!</b>x');
  });
});

describe('parseTemplate (legacy variables)', () => {
  it('lower-cases and dedupes fields', () => {
    expect(client.parseTemplate('Dear {{ Name }}, {{name}} at {{clinic_1}}').variables).toEqual(['name', 'clinic_1']);
  });

  it.each(['{{}}', '{{ Person-Name }}', "{{ Person's Name }}", '{{ keyword }', '{{#x}}'])('rejects %s with a TemplateError', (t) => {
    expect(() => client.parseTemplate(t)).toThrow(TemplateError);
  });
});

describe('protectedFieldProblems (SA-66 §3.2, M7)', () => {
  it('needs {{protectedlink}} in the body; only recipient and protectedlink anywhere, fallbacks included', async () => {
    const { protectedFieldProblems } = await import('./index.js');
    expect(protectedFieldProblems({ subject: 'For {{recipient}}', bodyHtml: '<p>Open {{protectedlink}}</p>' })).toEqual({ linkMissing: false, notAllowed: [] });
    expect(protectedFieldProblems({ subject: '{{protectedlink}}', bodyHtml: '<p>Hi</p>' })).toEqual({ linkMissing: true, notAllowed: [] });
    expect(protectedFieldProblems({ previewText: '{{name|there}}', bodyHtml: '{{protectedlink}} {{NRIC}}' })).toEqual({ linkMissing: false, notAllowed: ['name', 'nric'] });
    expect(protectedFieldProblems({ bodyHtml: '{{bad' })).toBeNull();
  });
});
