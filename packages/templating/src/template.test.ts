import { describe, expect, it } from 'vitest';
import { TemplateError } from './index.js';
import { emailRenderer, TemplateRenderer } from './template.js';

// Legacy's cases, same inputs and expected bytes: legacy/shared/src/tests/templating/template-client.test.ts.
// SMS and Telegram cases are left out (email only, D-010); so is filterImageSources (not ported).
// `new TemplateRenderer()` is legacy's `new TemplateClient({})`: xss's default allowlist.
const client = new TemplateRenderer();

describe('template: basic (legacy :15-61)', () => {
  it('no params', () => expect(client.template('Hello world', {})).toBe('Hello world'));
  it('has params', () => expect(client.template('Hello {{name}}', { name: 'test' })).toBe('Hello test'));
  it('missing params are replaced with an empty string', () => expect(client.template('Hello {{name}}', {})).toBe('Hello '));
  it('supports underscore in keyword', () => {
    expect(client.template('Your postal code: {{postal_cd}}', { postal_cd: '123456' })).toBe('Your postal code: 123456');
  });
  it('link conversion only if param ends with _url or _link', () => {
    const params = { test_url: 'www.google.com', test_link: 'www.yahoo.com', notalink: 'www.youtube.com' };
    expect(client.template('Your link is: {{test_url}}', params)).toBe('Your link is: <a href target="_blank">www.google.com</a>');
    expect(client.template('Your new link is: {{test_link}}', params)).toBe('Your new link is: <a href target="_blank">www.yahoo.com</a>');
    expect(client.template('Your final link is: {{notalink}}', params)).toBe('Your final link is: www.youtube.com');
  });
});

describe('template: parsing errors (legacy :63-85)', () => {
  it.each([
    ['unclosed curly braces', 'Hello {{'],
    ['empty variable', '{{}}'],
    ['special character: ^', '{{^^}}'],
    ['special character: &', '{{&ampersand}}'],
    ['special character: #', '{{#hash}}this should also be hidden{{/hash}}'],
    ['special character: !', '{{!var}}'],
    ['special character: >', '{{>var}}'],
    ['nested variables', '{{nested.var}}'],
    ['triple braces', '{{{triple_braces}}}'],
    ['single quote', "{{'}}"],
    ['should not allow strings in variables', "{{'hello'}}"],
  ])('%s : %s', (_, body) => {
    expect(() => client.template(body, {})).toThrow(TemplateError);
  });
});

describe('template: no backslash in front of special characters (legacy :87-99)', () => {
  it.each([
    ['Single quote', "'"],
    ['Backslash', '\\'],
    ['Line break', '\n'],
  ])('%s', (_, body) => expect(client.template(body, {})).toBe(body));
});

describe('template: config (legacy :102-190)', () => {
  const on = { replaceNewLines: true, removeEmptyLines: true };
  it('empty lines are kept by default', () => {
    expect(client.template('hello\n\n\n123', {}, { replaceNewLines: true })).toBe('hello<br /><br /><br />123');
  });
  it('empty lines are removed', () => expect(client.template('hello\n\n\n123', {}, on)).toBe('hello<br />123'));
  it('empty lines with empty tags are removed', () => expect(client.template('<b></b>\n<b></b>\n', {}, on)).toBe('<br />'));
  it('empty lines with nested empty tags are removed', () => expect(client.template('<b><i></i></b>\n<b></b>\n', {}, on)).toBe('<br />'));
  it('empty lines with tags containing only spaces are removed', () => {
    expect(client.template('<b>\t\t</b>\n<b> </b>\n<b>\f</b>', {}, on)).toBe('<br />');
  });
  it('empty img, hr and br tags are kept', () => {
    const template = '<br/><hr/><img src="https://postman.gov.sg/static/media/ogp-logo.7ea2980a.svg"/>';
    expect(client.template(template, {}, on)).toBe(template);
  });
  const table = `<table>\n<tr>\n<th>Firstname</th>\n</tr>\n\n</table>`;
  it('empty lines in tables are kept by default', () => {
    expect(client.template(table, {}, { replaceNewLines: true })).toBe('<table><br /><tr><br /><th>Firstname</th><br /></tr><br /><br /></table>');
  });
  it('empty lines in tables are removed', () => {
    expect(client.template(table, {}, { replaceNewLines: true, removeEmptyLinesFromTables: true })).toBe('<table><tr><th>Firstname</th></tr></table>');
  });
});

describe('parseTemplate variables (legacy :193-205)', () => {
  it('unique, lower-cased, in order of appearance', () => {
    expect(client.parseTemplate('{{ blah }} {{chip}}{{ BLAH}} {{chip}} {{F1sh}}').variables).toEqual(['blah', 'chip', 'f1sh']);
  });
  it('empty when there are no keywords', () => expect(client.parseTemplate('fishpaste is good').variables).toEqual([]));
});

describe('template: email xss (legacy :208-239)', () => {
  const body =
    'XSS Test<b>bold</b><u>underline</u><i>italic</i>' +
    '<img src="https://postman.gov.sg/static/media/ogp-logo.7ea2980a.svg"></img>' +
    '<a href="https://open.gov.sg">Open.gov.sg</a>';
  it('allows b, i, u, br, a, img tags', () => expect(emailRenderer.template(body, {})).toBe(body));
  it('does not allow any other html tags', () => {
    expect(emailRenderer.template("<script>alert('xss!')</script>" + body, {})).toBe("alert('xss!')" + body);
  });
  it('strips params of tags', () => {
    expect(emailRenderer.template('test {{xss}} {{text}}', { xss: "<script>alert('xss!')</script>", text: 'hello' })).toBe("test alert('xss!') hello");
  });
});

describe('replaceNewLinesAndSanitize: email (legacy :308-328)', () => {
  it('keeps a keyword in a href', () => {
    expect(emailRenderer.replaceNewLinesAndSanitize('<a href="{{protectedlink}}">link</a>')).toBe('<a href="{{protectedlink}}">link</a>');
  });
  it('strips a href with a keyword and prohibited values', () => {
    expect(emailRenderer.replaceNewLinesAndSanitize('<a href="fakemailto:{{recipient}}">link</a>')).toBe('<a href>link</a>');
  });
  it('keeps a keyword in an img src', () => {
    expect(emailRenderer.replaceNewLinesAndSanitize('<img src="{{protectedimage}}">')).toBe('<img src="{{protectedimage}}">');
  });
});

// Not in legacy's tests; legacy behaviour from template-client.ts:76,99-130.
describe('template: fields (legacy template-client.ts)', () => {
  it('a missing recipient throws', () => {
    expect(() => emailRenderer.template('Hi {{recipient}}', {})).toThrow(new TemplateError('Param recipient not found'));
    expect(() => emailRenderer.template('Hi {{recipient}}', { recipient: '' })).toThrow(TemplateError);
  });
  it('a field named like an Object property is just a missing field (departs from legacy, SA-26)', () => {
    expect(emailRenderer.template('[{{constructor}}][{{tostring}}][{{__proto__}}]', {})).toBe('[][][]');
    expect(emailRenderer.template('{{constructor}}', { constructor: 'x' })).toBe('x');
  });
  it('field names match case-insensitively', () => {
    expect(emailRenderer.template('Hi {{Name}}', { NAME: 'Tan' })).toBe('Hi Tan');
  });
  it('an http _url field becomes a working link in email', () => {
    expect(emailRenderer.template('{{appt_url}}', { appt_url: 'https://go.gov.sg/x' })).toBe('<a href="https://go.gov.sg/x" target="_blank">https://go.gov.sg/x</a>');
  });
  it('a javascript: _link value loses its href', () => {
    expect(emailRenderer.template('{{x_link}}', { x_link: 'javascript:alert(1)' })).toBe('<a href target="_blank">javascript:alert(1)</a>');
  });
});
