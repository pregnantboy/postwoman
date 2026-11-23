import mustache from 'mustache';
import type { IFilterXSSOptions } from 'xss';
import { xss } from './xss-options.js';

// Port of legacy/shared/src/templating/template-client.ts and errors.ts: the parts the save path
// needs (sanitise, parse fields), with no cheerio, so the web bundle can import it. template() for
// sending is in template.ts, on its own subpath (P-11).
// Legacy's image-host filter (filterImageSources) isn't ported; the server never used it. S-033 checks
// hosts in images.ts instead (SA-47).

export class TemplateError extends Error {}

export class TemplateClient {
  constructor(
    private readonly xssOptions: IFilterXSSOptions = {},
    protected readonly lineBreak = '<br />',
  ) {}

  filterXSS(value: string): string {
    return xss.filterXSS(value, this.xssOptions);
  }

  /** New lines become line breaks, then non-allowlisted HTML is removed (legacy :54-56). */
  replaceNewLinesAndSanitize(value: string): string {
    return this.filterXSS(value.replace(/(\n|\r\n)/g, this.lineBreak));
  }

  /**
   * The fields a template uses, lower-cased and unique (except those used only with a fallback,
   * S-038, which are in `fallbacks`), and with `params` the tokens to join
   * (legacy parseTemplate :66-158). Throws TemplateError with legacy's messages for blank or
   * invalid keywords, and when `recipient` has no value.
   */
  parseTemplate(templateBody: string, params?: Record<string, string>): { variables: string[]; fallbacks: string[]; tokens: string[] } {
    const variables = new Set<string>();
    const fallbacks = new Set<string>();
    const tokens: string[] = [];
    // Keys match case-insensitively; a later duplicate wins, as lodash mapKeys (legacy :76). A Map, so
    // {{constructor}} with no such column is empty; legacy's plain object rendered Object's own function (SA-26).
    const dict = new Map(Object.entries(params ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    try {
      for (const [tokenType, token] of mustache.parse(templateBody)) {
        if (tokenType === 'name') {
          // S-038 (D-025): {{name|there}} renders "there" when name is empty or missing. Legacy rejected
          // any | in a keyword (the \W check below), so no template that worked there changes.
          const bar = String(token).indexOf('|');
          const fallback = bar === -1 ? undefined : String(token).slice(bar + 1).trim();
          const key = (bar === -1 ? String(token) : String(token).slice(0, bar).trim()).toLowerCase();
          if (key.length === 0) {
            throw new TemplateError('Blank template variable provided.\nA correct example is {{person}}, an incorrect example is {{}}.');
          }
          // only letters, numbers and underscore, which also prevents code execution
          if (/\W/.test(key)) {
            throw new TemplateError(
              `Invalid characters in the keyword: {{${key}}}.\nCheck that the keywords only contain letters, numbers and underscore.\nKeywords like {{ Person-Name }} are not allowed, but {{ Person_Name }} is allowed.`,
            );
          }
          // A field used only with a fallback isn't one the recipients file must have (S-038).
          (fallback === undefined ? variables : fallbacks).add(key);
          if (!params) continue;
          const given = dict.get(key);
          const value = fallback === undefined || given?.trim() ? given : fallback;
          if (value) {
            // A field ending in _url or _link becomes a link (legacy :106-117).
            tokens.push(key.endsWith('_url') || key.endsWith('_link') ? `<a href="${value}" target="_blank">${value}</a>` : value);
            continue;
          }
          // Other missing or empty fields render as nothing; recipient must have a value.
          if (key === 'recipient') throw new TemplateError(`Param ${key} not found`);
        } else if (tokenType === 'text') {
          tokens.push(String(token));
        } else {
          throw new TemplateError(
            "Check that the keywords only contain letters, numbers and underscore.\nKeywords like {{ Person's Name }} are not allowed, but {{ Person_Name }} is allowed.",
          );
        }
      }
      // A field also used without a fallback is required, so only in variables.
      return { variables: [...variables], fallbacks: [...fallbacks].filter((f) => !variables.has(f)), tokens };
    } catch (err) {
      const message = (err as Error).message;
      if (message.includes('Unclosed tag')) {
        throw new TemplateError(
          'Check that all the keywords have double curly brackets around them.\nA correct example is {{ keyword }}, and incorrect ones are {{ keyword } or {{ keyword . ',
        );
      }
      // reserved characters in mustache are '^', '#' and '/'
      if (message.includes('Unclosed section') || message.includes('Unopened section')) {
        throw new TemplateError(
          "Check that the keywords only contain letters, numbers and underscore.\nKeywords like {{ Person's Name }} are not allowed, but {{ Person_Name }} is allowed.",
        );
      }
      throw err;
    }
  }
}
