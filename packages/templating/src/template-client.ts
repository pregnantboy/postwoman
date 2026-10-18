import mustache from 'mustache';
import type { IFilterXSSOptions } from 'xss';
import { xss } from './xss-options.js';

// Port of legacy/shared/src/templating/template-client.ts and errors.ts: the parts the save path
// needs (sanitise, parse fields). ponytail: template(), pre/postProcessTemplate and the image-host
// filter come with sending (cheerio rc.10 pin, FE-2 E2).

export class TemplateError extends Error {}

export class TemplateClient {
  constructor(
    private readonly xssOptions: IFilterXSSOptions = {},
    private readonly lineBreak = '<br />',
  ) {}

  filterXSS(value: string): string {
    return xss.filterXSS(value, this.xssOptions);
  }

  /** New lines become line breaks, then non-allowlisted HTML is removed (legacy :54-56). */
  replaceNewLinesAndSanitize(value: string): string {
    return this.filterXSS(value.replace(/(\n|\r\n)/g, this.lineBreak));
  }

  /**
   * The fields a template uses, lower-cased and unique (legacy parseTemplate :66-158, variables
   * only). Throws TemplateError with legacy's messages for blank or invalid keywords.
   */
  parseTemplate(templateBody: string): { variables: string[] } {
    const variables = new Set<string>();
    try {
      for (const [tokenType, token] of mustache.parse(templateBody)) {
        if (tokenType === 'name') {
          const key = String(token).toLowerCase();
          if (key.length === 0) {
            throw new TemplateError('Blank template variable provided.\nA correct example is {{person}}, an incorrect example is {{}}.');
          }
          // only letters, numbers and underscore, which also prevents code execution
          if (/\W/.test(key)) {
            throw new TemplateError(
              `Invalid characters in the keyword: {{${key}}}.\nCheck that the keywords only contain letters, numbers and underscore.\nKeywords like {{ Person-Name }} are not allowed, but {{ Person_Name }} is allowed.`,
            );
          }
          variables.add(key);
        } else if (tokenType !== 'text') {
          throw new TemplateError(
            "Check that the keywords only contain letters, numbers and underscore.\nKeywords like {{ Person's Name }} are not allowed, but {{ Person_Name }} is allowed.",
          );
        }
      }
      return { variables: [...variables] };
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
