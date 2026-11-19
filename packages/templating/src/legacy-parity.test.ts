import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emailRenderer, TemplateRenderer } from './template.js';

// S-032 parity (FE-113). legacy-parity.json holds legacy's own output: legacy/shared/src/templating
// at legacy a06cbe6, bundled with esbuild and run on each case with legacy's email client
// (XSS_EMAIL_OPTION) and its bare client (`new TemplateClient({})`, as legacy's tests). Cases are
// legacy's email tests (template-client.test.ts) plus case-insensitive keys, _url/_link, \n and \r\n,
// Squirrelly backslashes, sanitisation and errors. Ours must give the same bytes, or the same
// error message, except for the deliberate departures below.
type Out = string | { error: string };
type Fixture = { body: string; params: Record<string, string>; config?: object; legacy: Record<Client, Record<Fn, Out>> };
type Client = 'email' | 'default';
type Fn = 'template' | 'sanitise';

const fixtures: Fixture[] = JSON.parse(readFileSync(new URL('./legacy-parity.json', import.meta.url), 'utf8'));
const clients = { email: emailRenderer, default: new TemplateRenderer() };

// Where we differ from legacy on purpose, keyed by case body: what we give instead.
const DEPARTURES: Record<string, Partial<Record<Client, Partial<Record<Fn, Out>>>>> = {
  // S-033 row R (ADR 0005): an <img> not on an allowed host is removed whole, a {{field}} src left empty included.
  '<img src="cid:logo"><img src="{{ img }}">': { email: { template: '<img src="cid:logo">' }, default: { template: '' } },
  '<p>Hi</p><img src="https://evil.example/p.png">': { email: { template: '<p>Hi</p>' }, default: { template: '<p>Hi</p>' } },
  // D-048: merged header cells keep colspan/rowspan on th, as on td.
  '<table><tr><th colspan="2" rowspan="2">H</th></tr></table>': {
    email: { template: '<table><tr><th colspan="2" rowspan="2">H</th></tr></table>', sanitise: '<table><tr><th colspan="2" rowspan="2">H</th></tr></table>' },
  },
  // D-068: a style declaration with url( loads remote content, so it is dropped.
  '<p style="color:red;background:url(https://evil.example/x.png)">x</p>': {
    email: { template: '<p style="color:red;">x</p>', sanitise: '<p style="color:red;">x</p>' },
  },
  // SA-26: legacy rendered Object's own constructor function for {{constructor}}; a missing field is empty.
  '[{{constructor}}][{{tostring}}]': { email: { template: '[][]' }, default: { template: '[][]' } },
};

const run = (f: () => string): Out => {
  try {
    return f();
  } catch (e) {
    return { error: (e as Error).message };
  }
};

describe('S-032: same bytes as legacy templating (legacy-parity.json)', () => {
  it('has every departure among the fixtures', () => {
    expect(Object.keys(DEPARTURES).filter((body) => !fixtures.some((f) => f.body === body))).toEqual([]);
  });

  describe.each(['email', 'default'] as const)('%s client', (client) => {
    it.each(fixtures.map((f) => [JSON.stringify(f.body).slice(0, 60), f] as const))('%s', (_, f) => {
      const c = clients[client];
      const ours = { template: run(() => c.template(f.body, f.params, f.config)), sanitise: run(() => c.replaceNewLinesAndSanitize(f.body)) };
      const expected = { ...f.legacy[client], ...DEPARTURES[f.body]?.[client] };
      expect(ours).toEqual(expected);
    });
  });
});
