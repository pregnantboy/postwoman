import { describe, expect, it } from 'vitest';
import { attributeFallback, emailTemplateClient } from './index.js';
import { emailRenderer } from './template.js';

// S-038 (D-025): {{field|fallback}}. legacy-parity.test.ts proves templates without a | still give legacy's bytes.
const t = (body: string, params: Record<string, string> = {}) => emailRenderer.template(body, params);

describe('S-038 fallback values', () => {
  it('renders the fallback when the field is missing, empty or blank, and the value when there is one', () => {
    expect(t('Hi {{name|there}}')).toBe('Hi there');
    expect(t('Hi {{name|there}}', { name: '' })).toBe('Hi there');
    expect(t('Hi {{name|there}}', { name: '  ' })).toBe('Hi there');
    expect(t('Hi {{name|there}}', { Name: 'Ana' })).toBe('Hi Ana');
  });

  it('trims around the bar, keeps the fallback as written, and splits on the first bar only', () => {
    expect(t('Hi {{ Name | Dear Friend, }}')).toBe('Hi Dear Friend,');
    expect(t('{{a|b|c}}')).toBe('b|c');
    expect(t('Hi {{name|}}!')).toBe('Hi !');
  });

  it('links a _url fallback as it links a value, and sanitises it', () => {
    expect(t('{{form_url|https://go.gov.sg/x}}')).toBe('<a href="https://go.gov.sg/x" target="_blank">https://go.gov.sg/x</a>');
    expect(t('{{name|<script>x</script>friend}}')).toBe('xfriend');
  });

  it('a field used only with a fallback is not one the recipients file must have', () => {
    expect(emailTemplateClient.parseTemplate('{{name|there}} {{clinic}}').variables).toEqual(['clinic']);
    expect(emailTemplateClient.parseTemplate('{{name|there}} {{NAME}}').variables).toEqual(['name']);
    expect(emailTemplateClient.parseTemplate('{{name|there}} {{clinic}} {{date|soon}}').fallbacks).toEqual(['name', 'date']);
    expect(emailTemplateClient.parseTemplate('{{name|there}} {{NAME}}').fallbacks).toEqual([]);
  });

  it('checks the field name as before', () => {
    expect(() => t('{{|there}}')).toThrow('Blank template variable');
    expect(() => t('{{first-name|there}}')).toThrow('Invalid characters in the keyword: {{first-name}}');
  });
});

describe('D-160 (2): a fallback in a link address or image source', () => {
  it('survives a save instead of being stripped', () => {
    const html = '<p><a href="{{form_url|https://go.gov.sg/x}}">go</a><img src="{{ img | x }}"></p>';
    expect(emailTemplateClient.filterXSS(html)).toBe(html);
  });

  it('can never break out of its attribute: a quote or < in the fallback is stripped as before', () => {
    expect(emailTemplateClient.filterXSS(`<a href='{{u|" onclick="x}}'>go</a>`)).toBe('<a href>go</a>');
    expect(emailTemplateClient.filterXSS('<img src="{{u|<b>}}">')).toBe('<img src>');
  });

  it('is found as "|fallback" with where and its label, the first one only; text fallbacks are not', () => {
    expect(attributeFallback('<a href="{{form_url| https://go.gov.sg/x?a=1&amp;b=2 }}">Book <b>your</b>\n slot</a><img src="{{img|y}}">')).toEqual({
      fallback: '|https://go.gov.sg/x?a=1&b=2',
      place: 'link',
      label: 'Book your slot',
    });
    expect(attributeFallback('<p>{{name|there}}</p><img alt="Clinic &amp; map" src="{{img|}}">')).toEqual({ fallback: '|', place: 'image', label: 'Clinic & map' });
    expect(attributeFallback('<img src="{{img|y}}"><a href="{{u|x}}">go')).toEqual({ fallback: '|y', place: 'image', label: '' });
    expect(attributeFallback('<a href="{{u|x}}">go <i>now')).toEqual({ fallback: '|x', place: 'link', label: 'go now' });
    expect(attributeFallback('<p title="{{a|b}}">{{name|there}}</p><a href="{{form_url}}">go</a>')).toBeNull();
  });
});
