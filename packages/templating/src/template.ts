import cheerioDefault from 'cheerio';
import type { Element, Node } from 'cheerio';
import { isAllowedImageSrc } from '@postwoman/contracts';
import { filterImages } from './images.js';
import { TemplateClient } from './template-client.js';
import { XSS_EMAIL_OPTION } from './xss-options.js';

// template() for sending: port of legacy/shared/src/templating/template-client.ts:161-240 and
// interfaces.ts. On its own subpath (@postwoman/templating/template) because of cheerio, pinned to
// legacy's 1.0.0-rc.10, so the web bundle never pulls it in (P-11, D-075).

// cheerio rc.10 is CommonJS: Node's ESM loader only sees module.exports, as the default export.
const cheerio = cheerioDefault as unknown as typeof import('cheerio');

/** legacy interfaces.ts; every option is off by default, and legacy's email worker sets none. */
export interface TemplatingConfig {
  /** \n and \r\n become the line break. */
  replaceNewLines: boolean;
  /** Collapses consecutive line breaks, after removing tags left empty by blank fields. */
  removeEmptyLines: boolean;
  /** Drops new lines inside <table>, which would otherwise become line breaks hoisted above it. */
  removeEmptyLinesFromTables: boolean;
  /** Called for each foreign <img> removed (S-033 row R), so the worker can count them (IE-42). */
  onImageDropped?: () => void;
  /** FILES_PUBLIC_ORIGIN: uploaded images from it are allowed too (S-138, SA-67). */
  filesOrigin?: string;
}

const DEFAULTS: TemplatingConfig = { replaceNewLines: false, removeEmptyLines: false, removeEmptyLinesFromTables: false };
// Two or more <br>, <br/> or <br /> in a row (legacy :233-235).
const CONSECUTIVE_LINEBREAK_REGEX = /(\s)*(<br\s*\/?>(\s)*(\n|\r\n)?){2,}/g;

export class TemplateRenderer extends TemplateClient {
  /**
   * Fills the fields from `params` and sanitises the result (legacy :161-181). Missing fields
   * render as nothing, or as their fallback (S-038); a missing `recipient` throws TemplateError.
   * Then, with the fields filled, every <img> not on an allowed host is removed whole (S-033, ADR
   * 0005 row R): a {{field}} src or a value holding an <img> can't load from elsewhere, in a test, the preview or a send.
   */
  template(templateBody: string, params: Record<string, string>, config?: Partial<TemplatingConfig>): string {
    const options = { ...DEFAULTS, ...config };
    const { tokens } = this.parseTemplate(this.preProcessTemplate(templateBody, options), params);
    // Legacy strips a '\' before ' and \, and turns a literal \n into a new line (left over from
    // Squirrelly escaping); kept so the same template renders the same bytes.
    const templated = tokens
      .join('')
      .replace(/\\([\\'])/g, '$1')
      .replace(/\\n/g, '\n');
    const html = filterImages(this.filterXSS(templated), (src) => {
      const ok = isAllowedImageSrc(src, { field: false, filesOrigin: options.filesOrigin });
      if (!ok) options.onImageDropped?.();
      return ok;
    });
    return this.postProcessTemplate(html, options);
  }

  preProcessTemplate(template: string, options: TemplatingConfig): string {
    let result = template;
    if (options.removeEmptyLinesFromTables) {
      result = result.replace(/<table(\s+.*?|\s*)>(.*?)<\/table\s*>/gs, (match) => match.replace(/(\r\n|\r|\n)/g, ''));
    }
    if (options.replaceNewLines) result = result.replace(/(\n|\r\n)/g, this.lineBreak);
    return result;
  }

  postProcessTemplate(template: string, options: TemplatingConfig): string {
    if (!options.removeEmptyLines) return template;
    // Remove empty tags, then their emptied parents, so the line-break collapse also works on
    // lines that held only empty tags.
    const $ = cheerio.load(template, { xmlMode: true });
    const removeEmpty = (el: Node | null): void => {
      if (!el) return;
      const nonEmptyChildren = el.type === 'tag' ? (el as Element).children.filter((c) => c.type !== 'text' || (c as unknown as { data?: string }).data?.trim()) : [];
      if (nonEmptyChildren.length > 0) return;
      const parent = el.parent;
      $(el).remove();
      removeEmpty(parent);
    };
    $('*')
      .not('br, hr, img')
      .each((_, el) => removeEmpty(el));
    return $.html().replace(CONSECUTIVE_LINEBREAK_REGEX, this.lineBreak);
  }
}

/** The email renderer legacy's worker used (legacy/worker/src/core/loaders/message-worker/email.class.ts:14). */
export const emailRenderer = new TemplateRenderer(XSS_EMAIL_OPTION);
