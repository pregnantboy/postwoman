import { fileFix, getFilesOrigin, type Known } from '../editor/file-status.js';
import type { TemplateProblem } from './templateCheck.js';
import { attributeFallbackFix, imageSrcProblem, protectedFieldFix, protectedLinkFix, normaliseEmail, SENDER_NAME_PATTERN, type CampaignMessage, type LastTest, type RecipientsReview, type RecipientsState } from '@postwoman/contracts';

// Things that stop a send (J5, D-067: drafts save anything, problems block sending), as the campaign
// page's section flags (D-090, D-093, D-095; mockups/campaign-page.html "Notes for the build"). Each one
// is worded as its fix, belongs to one section and points at the field that fixes it. The section
// flags and the Send reason both come from one blockersFor() call, so they can't disagree (SA-29 S1).

export const SECTIONS = ['to', 'from', 'message', 'test'] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_NAMES: Record<Section, string> = { to: 'To', from: 'From', message: 'Message', test: 'Test' };

/**
 * todo: not done yet (grey "To do"); busy: in progress ("Checking…"); fix: something is wrong (red "Fix this", D-093 (1));
 * rec: recommended, never blocks Send (navy "Recommended": only Test, D-106).
 */
export type BlockerKind = 'todo' | 'busy' | 'fix' | 'rec';
export type SectionStatus = 'done' | BlockerKind;

export interface Blocker {
  text: string;
  section: Section;
  kind: BlockerKind;
  field?: 'fromName' | 'subject' | 'previewText' | 'bodyHtml' | 'replyTo';
}

export interface BlockerInput {
  message: CampaignMessage;
  recipients: { state: RecipientsState | null; review: RecipientsReview | null };
  /** From the draft (FE-38); undefined until the draft has it. */
  lastTest?: LastTest;
  /** Where the {{fields}} don't parse (useTemplateCheck): null if they do, undefined while the parser loads. */
  templateProblem?: TemplateProblem;
  /** The message's fields now (useTemplateCheck), so a missing-field blocker follows edits; review.fields until it loads. */
  messageFields?: string[];
  /** The body's first {{field|x}} in a link or image source (useTemplateCheck, D-160 (2)). */
  attributeFallback?: { fallback: string; place: 'link' | 'image'; label: string } | null;
  /** For a Singpass-verified campaign only: its Message A rules (useTemplateCheck, SA-66 §3.2). */
  protectedProblems?: { linkMissing: boolean; notAllowed: string[] } | null;
  /** Uploaded images and attachments in the body (file-status.ts filesIn), with what this tab knows of each (S-138, S-036). */
  files?: { label: string; status: Known; name?: string }[];
}

/** The server's address check (contracts normaliseEmail), so the page and the server agree (SA-29). */
export const isEmail = (s: string) => normaliseEmail(s) !== null;
export const textOf = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
/**
 * The fix for the body's first image the server won't test or send (S-033, D-134 (1), (4)), or null.
 * The same predicate and copy as the server (contracts); an empty src loads nothing, as there.
 */
export const imageProblemOf = (html: string) =>
  [...new DOMParser().parseFromString(html, 'text/html').images].map((i) => (i.getAttribute('src') ?? '').trim()).filter(Boolean).map((src) => imageSrcProblem(src, getFilesOrigin())).find(Boolean) ?? null;

/**
 * The editor emits HTML already through the server's sanitiser (SA J3), so the client's body is
 * what the server stores: "Write your message" also covers a body that was only invalid HTML
 * (legacy email-template.service.ts:178-184), without waiting for a save.
 */
const WHERE: Record<string, string> = { subject: ' (in the subject)', previewText: ' (in the preview text)', bodyHtml: ' (in the message)', unknown: '' };

export function blockersFor({ message, recipients, lastTest, templateProblem, messageFields, attributeFallback, protectedProblems, files = [] }: BlockerInput): Blocker[] {
  // A field a Singpass-verified message can't use is that blocker only, not also a missing column (as the server).
  const fields = protectedProblems ? messageFields?.filter((f) => !protectedProblems.notAllowed.includes(f)) : messageFields;
  const out: Blocker[] = [...recipientBlockers(recipients, fields)];
  const fromName = message.fromName?.trim() ?? '';
  if (!fromName) out.push({ text: 'Add a sender name', section: 'from', kind: 'todo', field: 'fromName' });
  else if (!SENDER_NAME_PATTERN.test(fromName)) {
    out.push({ text: 'Fix the sender name: use only letters, numbers, spaces, dashes and underscores', section: 'from', kind: 'fix', field: 'fromName' });
  }
  const replyTo = message.replyTo?.trim() ?? '';
  if (replyTo && !isEmail(replyTo)) out.push({ text: "Fix the reply-to address: it isn't a valid email address", section: 'from', kind: 'fix', field: 'replyTo' });
  // Subject and preview text are edited with the body, so their blockers are Message's (D-095).
  if (!message.subject?.trim()) out.push({ text: 'Add a subject', section: 'message', kind: 'todo', field: 'subject' });
  if (!textOf(message.bodyHtml ?? '')) out.push({ text: 'Write your message', section: 'message', kind: 'todo', field: 'bodyHtml' });
  const image = imageProblemOf(message.bodyHtml ?? '');
  if (image) out.push({ text: image, section: 'message', kind: 'fix', field: 'bodyHtml' });
  // The server's file_checking and file_unusable (SA-67 §7): wait while one is checked; a failed one is a fix. Named by
  // the server's name for the officer's own file, else by the officer's own link or alt text (FE-139).
  for (const f of files) {
    const text = fileFix(f.status, f.status === 'not_found' ? f.label : f.name || f.label);
    if (text) out.push({ text, section: 'message', kind: f.status === 'pending' || f.status === 'uploading' ? 'busy' : 'fix', field: 'bodyHtml' });
  }
  // The server's protected_link_missing and protected_field_not_allowed (SA-66 §3.2; UX-71 a-missing, a-field).
  if (protectedProblems?.linkMissing) out.push({ text: protectedLinkFix, section: 'message', kind: 'fix', field: 'bodyHtml' });
  for (const f of protectedProblems?.notAllowed ?? []) out.push({ text: protectedFieldFix(f), section: 'message', kind: 'fix' });
  // The server's fallback_in_attribute: fallbacks work in text only (D-160 (2)).
  if (attributeFallback) out.push({ text: attributeFallbackFix(attributeFallback.fallback, attributeFallback.place, attributeFallback.label), section: 'message', kind: 'fix', field: 'bodyHtml' });
  // The same check as the server's template_invalid (core campaigns/test-send.ts), on subject, preview text and body.
  if (templateProblem) {
    out.push({
      text: `Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}${WHERE[templateProblem]}`,
      section: 'message',
      kind: 'fix',
      ...(templateProblem !== 'unknown' && { field: templateProblem }),
    });
  }
  // A test is recommended, not required (D-106): the confirm dialog asks for an acknowledgement instead.
  if (lastTest?.status === 'changed') out.push({ text: 'Send another test', section: 'test', kind: 'rec' });
  else if (lastTest?.status !== 'current') out.push({ text: 'Send a test', section: 'test', kind: 'rec' });
  return out;
}

/**
 * Recipients blockers (FE-32; SA-23 P-14, R22). The ready import stays in use while a newer one is
 * checked, and a failed replacement leaves it in place. A missing field flags To, because the file
 * is what's checked; the To view offers "edit the message" (D-093 (5)).
 */
export function recipientBlockers({ state, review }: BlockerInput['recipients'], messageFields?: string[]): Blocker[] {
  // A mailing list (S-043): checked when uploaded, so only a deleted list, a missing column or nobody to send to.
  const target = state?.target;
  if (target?.type === 'list') {
    if (target.deleted) return [{ text: `Choose recipients: the list ${target.name} was deleted`, section: 'to', kind: 'fix' }];
    const missing = (messageFields ?? review?.fields.filter((f) => !f.found).map((f) => f.field) ?? []).filter((f) => !target.columns.includes(f));
    const out: Blocker[] = missing.map((f) => ({ text: `Message uses {{${f}}}, which isn't in your recipients`, section: 'to' as const, kind: 'fix' as const }));
    if (review && review.counts.willReceive === 0) out.unshift({ text: `Change recipients: no one on ${target.name} can receive this email`, section: 'to', kind: 'fix' });
    return out;
  }
  if (state?.pending?.status === 'processing') return [{ text: 'Recipients are still being checked: wait for checking to finish', section: 'to', kind: 'busy' }];
  if (!state?.ready) {
    return state?.pending?.status === 'failed'
      ? [{ text: `Fix your recipients file: ${state.pending.filename} couldn't be used`, section: 'to', kind: 'fix' }]
      : [{ text: 'Add recipients', section: 'to', kind: 'todo' }];
  }
  const columns = state.ready.columns;
  const missing = messageFields ? messageFields.filter((f) => !columns.includes(f)) : (review?.fields.filter((f) => !f.found).map((f) => f.field) ?? []);
  const out: Blocker[] = missing.map((f) => ({ text: `Message uses {{${f}}}, which isn't in your recipients`, section: 'to' as const, kind: 'fix' as const }));
  if (!review) return out;
  if (review.counts.willReceive === 0) out.unshift({ text: `Upload a different file: no one in ${review.filename} can receive this email`, section: 'to', kind: 'fix' });
  return out;
}

const RANK: Record<SectionStatus, number> = { done: 0, rec: 1, todo: 1, busy: 2, fix: 3 };

/** A section's flag: the worst of its blockers (fix > busy > todo, rec), or done. */
export function sectionStatus(blockers: Blocker[], section: Section): SectionStatus {
  return blockers.filter((b) => b.section === section).reduce<SectionStatus>((worst, b) => (RANK[b.kind] > RANK[worst] ? b.kind : worst), 'done');
}

const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const TODO_NOUN: Partial<Record<Section, string>> = { to: 'recipients', from: 'a sender name', message: 'a message' };

/**
 * Why Send and Schedule are unavailable, from the same blockers as the flags (mockups/campaign-page.html
 * CFG, UX-31 M5): unsaved From changes alone (D-095); otherwise one sentence with everything left, in
 * order: flagged sections, waiting for the file, what's to do. Test never blocks (D-106). Null when
 * nothing blocks sending.
 */
export function sendReason(blockers: Blocker[], { fromDirty = false }: { fromDirty?: boolean } = {}): string | null {
  if (fromDirty) return 'Save or cancel your changes to From first.';
  const status = Object.fromEntries(SECTIONS.map((s) => [s, sectionStatus(blockers, s)])) as Record<Section, SectionStatus>;
  const flagged = SECTIONS.filter((s) => s !== 'test' && status[s] === 'fix');
  const todo = SECTIONS.filter((s) => s !== 'test' && status[s] === 'todo').map((s) => TODO_NOUN[s]!);
  const steps = [status.to === 'busy' && 'wait for your recipients to be checked', todo.length && `add ${join(todo)}`].filter((x): x is string => !!x);
  // "a, and b" after "Then"; "a, then b" when it's the whole sentence.
  const rest = (last: string) => (steps.length > 1 ? `${steps.slice(0, -1).join(', ')}${last}${steps.at(-1)}` : (steps[0] ?? ''));
  // An upload still being checked (UX-72 uploading, checking): "Wait for the virus check on flu-poster.png."
  const waitFile = blockers.find((b) => b.section === 'message' && b.kind === 'busy')?.text;
  if (flagged.length) {
    const n = flagged.length;
    const fix = `Fix the ${n === 1 ? 'flagged section' : `${n} flagged sections`} first: ${flagged.map((s) => SECTION_NAMES[s]).join(', ')}.`;
    return steps.length ? `${fix} Then ${rest(', and ')}.` : fix;
  }
  if (waitFile) return steps.length ? `${waitFile} Then ${rest(', and ')}.` : waitFile;
  if (status.to === 'busy') return `${capitalise(rest(', then '))}.`;
  if (todo.length) return `To send: ${rest(', then ')}.`;
  return null;
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
