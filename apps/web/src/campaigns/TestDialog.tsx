import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, InfoIcon, PlusIcon, SearchIcon, SendIcon } from 'lucide-react';
import { TEST_SEND_LIMIT, TEST_SEND_MAX_ADDRESSES, type EmailPreview, type LastTest, type RecipientRow, type RecipientRowsPage, type TestSendResult } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api, ApiError, clock } from '../api.js';
import { useContactUrl } from '../contact.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { isEmail, textOf, type Blocker } from './blockers.js';
import { Breakable } from './Breakable.js';
import { useDraft } from './CampaignLayout.js';
import { Letter } from './Preview.js';

// Send a test (S-050, J4, FE-44; mockups/campaign-page.html #test, test-send.html for every state;
// accessibility.md "Upload, checking and test send"). A form dialog: up to 5 addresses, the row whose
// fields fill the test (not a combobox: a file can have a million rows), and the result. The server
// reads the row itself and sends only to these addresses (D11, UX-27).

const n = (x: number) => x.toLocaleString('en');
const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
type Result = { kind: 'sent'; result: TestSendResult } | { kind: 'limit'; used: number; needed: number; retryAt: number } | { kind: 'error' };

type FieldError = { path: string; message: string };
/**
 * The server's per-address errors (`body.to.N`, N into the de-duplicated `to` it was sent) under every
 * field holding that address (D-102 (10)), keyed by field index.
 */
export function addressErrors(addresses: string[], to: string[], fields: FieldError[]): Record<number, string> {
  const byAddress = new Map(fields.filter((f) => /^body\.to\.\d+$/.test(f.path)).map((f) => [to[Number(f.path.split('.')[2])], f.message]));
  const found: Record<number, string> = {};
  addresses.forEach((a, i) => {
    const message = byAddress.get(a.trim().toLowerCase());
    if (message) found[i] = message;
  });
  return found;
}

export function TestDialog({ open, onClose, fields }: { open: boolean; onClose: () => void; fields: string[] }) {
  const { draft, recipients, withSavedVersion, setLastTest } = useDraft();
  // Its own status region: while the modal is open, everything outside it is aria-hidden, the page's
  // region included (accessibility.md: one region per view; the dialog is the view while it's open).
  const [said, setSaid] = useState({ text: '', n: 0 });
  const announce = (text: string) => setSaid((s) => ({ text, n: s.n + 1 }));
  const contactUrl = useContactUrl();
  const [addresses, setAddresses] = useState<string[]>([draft.officerEmail]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  // A new result scrolls the body back to the top, where it shows.
  useEffect(() => {
    if (result) top.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);
  const ready = recipients.state?.ready ?? null;
  const shownFields = fields.filter((f) => f !== 'recipient');

  // Each opening starts from the officer's own address and the first recipient (J4).
  useEffect(() => {
    if (!open) return;
    setAddresses([draft.officerEmail]);
    setErrors({});
    setResult(null);
  }, [open]);

  const picker = useRowPicker(open && !!ready, draft.id);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: Record<number, string> = {};
    addresses.forEach((a, i) => {
      if (!a.trim()) found[i] = 'Enter an email address, or remove this field.';
      else if (!isEmail(a)) found[i] = 'Enter an email address in the format name@example.com.';
    });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first !== undefined) return document.getElementById(`test-to-${first}`)?.focus();
    // Repeats are dropped quietly (components.md TestSendPanel).
    const to = [...new Set(addresses.map((a) => a.trim().toLowerCase()))];
    setBusy(true);
    setResult(null);
    try {
      const sent = await withSavedVersion((version) =>
        api<TestSendResult>('POST', `/api/campaigns/${draft.id}/test-send`, { version, to, ...(picker.row && { rowNo: picker.row.rowNo }) }),
      );
      setResult({ kind: 'sent', result: sent });
      setLastTest({ status: 'current', sentAt: sent.sentAt, to: sent.sent, rowNo: sent.row?.rowNo ?? null });
      announce(sentSentence(sent));
    } catch (err) {
      if (err instanceof ApiError && err.body.code === 'version_conflict') return onClose(); // the page's conflict banner takes over
      // Per-address refusals (D-102 (10): outside the allowlist): the server indexes the de-duplicated list,
      // so match by address and show its words under every field holding it.
      const found = err instanceof ApiError && err.status === 400 ? addressErrors(addresses, to, (err.body as { fields?: FieldError[] }).fields ?? []) : {};
      const first = Object.keys(found)[0];
      if (first !== undefined) {
        setErrors(found);
        return document.getElementById(`test-to-${first}`)?.focus();
      }
      if (err instanceof ApiError && err.body.code === 'rate_limited') {
        const b = err.body as unknown as { used: number; retryAt: number };
        setResult({ kind: 'limit', used: b.used, needed: to.length, retryAt: b.retryAt });
      } else setResult({ kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const done = result?.kind === 'sent';
  const count = new Set(addresses.map((a) => a.trim().toLowerCase()).filter(Boolean)).size || 1;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        // A body that scrolls under a header and a footer that stay put, at any height (UX-31 M3).
        className="flex max-h-[calc(100dvh-3rem)] max-w-[36rem] flex-col gap-0 overflow-hidden p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          // Opened at the top, so the hint and label show above the focused field (UX-39 L2a).
          document.getElementById('test-to-0')?.focus({ preventScroll: true });
          if (body.current) body.current.scrollTop = 0;
        }}
      >
        <p className="sr-only" role="status">
          <span key={said.n}>{said.text}</span>
        </p>
        <form noValidate onSubmit={(e) => void send(e)} className="flex min-h-0 flex-col">
          <DialogHeader className="px-6 pt-6 pb-4">
            <DialogTitle>Send a test email</DialogTitle>
            <DialogDescription>See exactly what recipients will get. Only the addresses below get the test.</DialogDescription>
          </DialogHeader>
          <div ref={body} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-6">
            {/* The result first, under the description, scrolled into view (UX-31 M3). */}
            <div ref={top} className="empty:hidden">
              {result?.kind === 'sent' && <SentAlert result={result.result} />}
              {result?.kind === 'limit' && <LimitAlert {...result} />}
              {result?.kind === 'error' && (
                <Alert variant="danger" role="alert">
                  <CircleAlertIcon aria-hidden="true" />
                  <AlertDescription>
                    <p className="font-semibold">We couldn't send the test</p>
                    <p>
                      Nothing was sent. Try again in a few minutes. If it keeps happening, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
                    </p>
                  </AlertDescription>
                </Alert>
              )}
            </div>

          <fieldset className="space-y-3" aria-describedby="test-to-hint">
            <legend className="text-base font-semibold">Send the test to</legend>
            <p id="test-to-hint" className="text-sm text-muted-foreground">
              Up to {TEST_SEND_MAX_ADDRESSES} email addresses.
            </p>
            {addresses.map((value, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="grow">
                  <label htmlFor={`test-to-${i}`} className="mb-1 block text-sm font-semibold">
                    Address {i + 1}
                  </label>
                  {errors[i] && (
                    <p id={`test-to-${i}-error`} className="mb-1 flex items-start gap-1.5 text-sm font-semibold text-danger">
                      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {errors[i]}
                    </p>
                  )}
                  <Input
                    id={`test-to-${i}`}
                    type="email"
                    autoComplete={i === 0 ? 'email' : 'off'}
                    value={value}
                    onChange={(e) => setAddresses((list) => list.map((a, j) => (j === i ? e.target.value : a)))}
                    aria-invalid={errors[i] ? true : undefined}
                    aria-describedby={`${errors[i] ? `test-to-${i}-error ` : ''}test-to-hint`}
                  />
                </div>
                {i > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove address ${i + 1}`}
                    onClick={() => {
                      setAddresses((list) => list.filter((_, j) => j !== i));
                      setErrors({});
                      requestAnimationFrame(() => document.getElementById(`test-to-${i - 1}`)?.focus());
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))}
            {addresses.length < TEST_SEND_MAX_ADDRESSES ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAddresses((list) => [...list, '']);
                  requestAnimationFrame(() => document.getElementById(`test-to-${addresses.length}`)?.focus());
                }}
              >
                <PlusIcon aria-hidden="true" />
                Add another address
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">You've added {TEST_SEND_MAX_ADDRESSES} addresses, the most for one test.</p>
            )}
          </fieldset>

          {ready ? (
            <RowPicker picker={picker} fields={shownFields} announce={announce} />
          ) : (
            <p className="text-sm text-muted-foreground">Your message has no fields to fill, so you can send a test before adding recipients.</p>
          )}


          </div>
          {/* Under 640 px: full width, the primary on top (UX-39 L2b). */}
          <DialogFooter className="border-t border-border px-6 py-4 max-sm:flex-col-reverse max-sm:items-stretch">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              {done ? 'Close' : 'Cancel'}
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy ? <Spinner /> : <SendIcon aria-hidden="true" />}
              {busy ? 'Sending test…' : `Send test to ${count} ${count === 1 ? 'address' : 'addresses'}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function sentSentence(r: TestSendResult): string {
  const at = clock(new Date(r.sentAt).getTime());
  return `Test sent to ${join(r.sent)} at ${at}${r.row ? `, using row ${n(r.row.rowNo)} (${r.row.recipient})` : ''}.`;
}

/** The result is announced through the dialog's status region (UX-26), so this alert isn't live. */
function SentAlert({ result }: { result: TestSendResult }) {
  return (
    <Alert variant="success">
      <CircleCheckIcon aria-hidden="true" />
      <AlertDescription>
        <p className="font-semibold">{sentSentence(result)}</p>
        <p>It can take a minute to arrive. If you can't find it, check your junk folder.</p>
        {result.failed.length > 0 && (
          <p className="mt-1 font-semibold text-danger">
            We couldn't send it to {join(result.failed.map((f) => f.to))}. Check {result.failed.length === 1 ? 'the address' : 'the addresses'} and try again.
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** D-084: all or nothing, with the time this whole test fits in the hour again. */
function LimitAlert({ used, needed, retryAt }: { used: number; needed: number; retryAt: number }) {
  const at = clock(retryAt);
  const room = TEST_SEND_LIMIT - used;
  return (
    <Alert variant="danger" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription>
        <p className="font-semibold">You've reached the limit of {TEST_SEND_LIMIT} test emails an hour</p>
        {room > 0 ? (
          <p>
            You've sent {used} test emails in the last hour, and this test needs {needed}. The limit is {TEST_SEND_LIMIT} an hour, and each address counts as one.
            Nothing was sent this time. Remove {needed - room} {needed - room === 1 ? 'address' : 'addresses'}, or send this test at {at}.
          </p>
        ) : (
          <p>Each address counts as one test email. Nothing was sent this time. You can send this test at {at}.</p>
        )}
      </AlertDescription>
    </Alert>
  );
}

interface Picker {
  row: RecipientRow | null;
  first: boolean;
  last: boolean;
  step: (dir: 'before' | 'after') => Promise<void>;
  find: (q: string) => Promise<RecipientRow[]>;
  choose: (row: RecipientRow) => void;
}

/** The row on the rows API (FE-32): the first that gets the email, then Previous/Next and Find. */
function useRowPicker(active: boolean, campaignId: number): Picker {
  const [row, setRow] = useState<RecipientRow | null>(null);
  const [first, setFirst] = useState(true);
  const [last, setLast] = useState(false);
  const rows = (query: string) => api<RecipientRowsPage>('GET', `/api/campaigns/${campaignId}/recipients/rows?${query}`).then((p) => p.rows);
  useEffect(() => {
    if (!active) return;
    void rows('limit=1').then((r) => {
      setRow(r[0] ?? null);
      setFirst(true);
      setLast(false);
    });
  }, [active]);
  return {
    row,
    first,
    last,
    step: async (dir) => {
      if (!row) return;
      const [next] = await rows(`${dir}=${row.rowNo}&limit=1`);
      if (!next) return dir === 'before' ? setFirst(true) : setLast(true);
      setRow(next);
      // Whether there's one more that way is learned on the next press; leaving one end reopens it.
      if (dir === 'after') setFirst(false);
      else setLast(false);
    },
    find: (q) => rows(`q=${encodeURIComponent(q)}&limit=20`),
    choose: (r) => {
      setRow(r);
      setFirst(false);
      setLast(false);
    },
  };
}

function RowPicker({ picker, fields, announce }: { picker: Picker; fields: string[]; announce: (text: string) => void }) {
  const { row, first, last } = picker;
  const summary = useRef<HTMLParagraphElement>(null);
  const [q, setQ] = useState('');
  const [matches, setMatches] = useState<RecipientRow[] | null>(null);
  const [searched, setSearched] = useState('');
  const find = async () => {
    const term = q.trim();
    if (!term) return;
    // Find searches every row; the test can use only rows that get the email (D-088).
    const found = (await picker.find(term).catch(() => [])).filter((r) => r.receives);
    setMatches(found);
    setSearched(term);
    announce(found.length ? `${found.length} ${found.length === 1 ? 'recipient matches' : 'recipients match'} "${term}".` : `No recipient matches "${term}".`);
  };
  const choose = (r: RecipientRow) => {
    picker.choose(r);
    setMatches(null);
    setQ('');
    requestAnimationFrame(() => summary.current?.focus());
    announce(`Using row ${n(r.rowNo)}, ${r.recipient}.`);
  };
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-semibold">Fill fields using</legend>
      <div className="space-y-3 rounded-lg bg-muted p-4">
        {row ? (
          <>
            <p ref={summary} id="row-now" tabIndex={-1} className="font-semibold">
              Row {n(row.rowNo)} · {row.recipient}
            </p>
            {fields.length > 0 && (
              // Names are CSV column names of any length: the column fits the longest up to 12rem, then wraps.
              // Under 640 px each name sits over its value, so values keep the width.
              <dl aria-labelledby="row-now" className="grid grid-cols-1 gap-x-4 text-[0.9375rem] sm:grid-cols-[minmax(6rem,max-content)_minmax(0,1fr)] sm:gap-y-1">
                {fields.map((f) => (
                  <div key={f} className="contents">
                    <dt className="max-w-[12rem] break-words text-muted-foreground">
                      <Breakable text={f} />
                    </dt>
                    <dd className="mb-1.5 min-w-0 break-words sm:mb-0">{row.params[f] || <span className="text-muted-foreground">(empty)</span>}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" unavailable={first} aria-disabled={first || undefined} aria-describedby={first ? 'first-row' : undefined} onClick={() => !first && void picker.step('before')}>
                <ChevronLeftIcon aria-hidden="true" />
                Previous recipient
              </Button>
              <Button type="button" variant="outline" size="sm" unavailable={last} aria-disabled={last || undefined} aria-describedby={last ? 'last-row' : undefined} onClick={() => !last && void picker.step('after')}>
                Next recipient
                <ChevronRightIcon aria-hidden="true" />
              </Button>
              <span id="first-row" className="sr-only">
                This is the first recipient.
              </span>
              <span id="last-row" className="sr-only">
                This is the last recipient.
              </span>
            </div>
          </>
        ) : (
          <p className="text-muted-foreground">Loading the first recipient…</p>
        )}
      </div>
      <div className="flex items-end gap-2">
        <div className="grow">
          <label htmlFor="rowq" className="mb-1 block text-sm font-semibold">
            Use a different recipient
          </label>
          <Input
            id="rowq"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void find();
              }
            }}
            aria-describedby="rowq-hint"
          />
          <p id="rowq-hint" className="mt-1 text-sm text-muted-foreground">
            Email address or row number
          </p>
        </div>
        <Button type="button" variant="outline" className="mb-6" onClick={() => void find()}>
          <SearchIcon aria-hidden="true" />
          Find
        </Button>
      </div>
      {matches && (
        <div className="space-y-2">
          {matches.length ? (
            <ul className="space-y-2">
              {matches.map((r) => (
                <li key={r.rowNo}>
                  <Button type="button" variant="outline" size="sm" onClick={() => choose(r)}>
                    Use row {n(r.rowNo)} · {r.recipient}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No recipient matches "{searched}". Check the spelling, or enter a row number.</p>
          )}
        </div>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------------------------------
// Preview and test (D-119, D-122, D-123; ux/redesign/envelope/preview-test.html, DESIGN.md "Preview and
// test"): the letter one row gets, a row picker, and "Send a test to me" with that row, in one dialog at
// #preview. The old TestDialog above stays until FE-75 mounts this one.

const sgt = (ms: number) => `${clock(ms)} SGT`;
const STORE = 'pw:test-to:';

/** Remembered test addresses, per officer on this browser (D-110 (3c)); cleared on sign-out and timeout (D-122 (9)). */
export function forgetTestAddresses() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(STORE)) localStorage.removeItem(key);
}
function rememberedAddresses(userId: number, fallback: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE + userId) ?? 'null') as unknown;
    if (Array.isArray(list) && list.length && list.every((a) => typeof a === 'string')) return list.slice(0, TEST_SEND_MAX_ADDRESSES);
  } catch {
    // unreadable: start again from the officer's own address
  }
  return [fallback];
}

/**
 * What stops a test, from the page's blockers (one source, SA-29 S1), as the server's draftBlockers('test'):
 * Test is only recommended (D-106), and recipients block only when the message has fields (D-084 (3)),
 * except a file still being checked, which always does.
 */
export function testBlockers(blockers: Blocker[], usesFields: boolean): Blocker[] {
  return blockers.filter((b) => b.kind !== 'rec' && (b.section !== 'to' || usesFields || b.kind === 'busy'));
}

/** The status line under "Send a test to me" (D-123 R1), times in SGT (D-122 (10)). */
export function testStatusLine(t: LastTest): string {
  if (t.status === 'current' && t.sentAt) return `Tested ${sgt(new Date(t.sentAt).getTime())}${t.rowNo ? `, row ${n(t.rowNo)}` : ''}`;
  if (t.status === 'changed' && t.sentAt) return `Changed since your last test (${sgt(new Date(t.sentAt).getTime())})`;
  return 'No test sent yet. Recommended.';
}

/** The primary's words: "Send test of row 2", "… to 3 addresses", or "Send test" with no row (D-084 (3)). */
export function sendLabel(rowNo: number | null, count: number): string {
  const base = rowNo === null ? 'Send test' : `Send test of row ${n(rowNo)}`;
  return count > 1 ? `${base} to ${count} addresses` : base;
}

type Row = { rowNo: number; recipient: string };
type Outcome = { kind: 'sent'; result: TestSendResult } | { kind: 'limit'; used: number; needed: number; retryAt: number } | { kind: 'error' };

export function PreviewTestDialog({ open, onClose, fields }: { open: boolean; onClose: () => void; fields: string[] }) {
  const { draft, message, recipients, revision, blockers, withSavedVersion, setLastTest, reload } = useDraft();
  const { user } = useSignedIn();
  const contactUrl = useContactUrl();
  const [said, setSaid] = useState({ text: '', n: 0 });
  const announce = (text: string) => setSaid((s) => ({ text, n: s.n + 1 }));

  // Opening saves pending edits first (D-123 R5), so the preview and the test are the saved draft.
  const [flush, setFlush] = useState<'saving' | 'failed' | 'saved'>('saving');
  const saveFirst = () => {
    setFlush('saving');
    withSavedVersion(async () => undefined).then(
      () => setFlush('saved'),
      () => setFlush('failed'),
    );
  };

  const ready = recipients.state?.ready ?? null;
  const willReceive = recipients.review?.counts.willReceive ?? null;
  const usesFields = fields.length > 0;
  // The picker shows whenever there's a file anyone can receive (D-122 (8)); hidden for nofile and nobody.
  const picking = !!ready && willReceive !== 0;

  const [row, setRow] = useState<Row | null>(null);
  const [edge, setEdge] = useState({ first: true, last: false });
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [problem, setProblem] = useState<'template' | 'error' | null>(null);
  const [addresses, setAddresses] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const note = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setAddresses(rememberedAddresses(user.id, draft.officerEmail));
    setErrors({});
    setOutcome(null);
    setRow(null);
    setEdge({ first: true, last: false });
    setPreview(null);
    saveFirst();
  }, [open]);

  const empty = !message.subject?.trim() && !textOf(message.bodyHtml ?? '');
  useEffect(() => {
    if (!open || flush === 'saving') return; // an empty message still loads, for the first row
    let live = true;
    api<EmailPreview>('GET', `/api/campaigns/${draft.id}/preview${row ? `?rowNo=${row.rowNo}` : ''}`).then(
      (p) => {
        if (!live) return;
        setPreview(p);
        setProblem(null);
        if (!row && p.row) setRow(p.row);
      },
      (err: unknown) => live && setProblem(err instanceof ApiError && err.body.code === 'template_invalid' ? 'template' : 'error'),
    );
    return () => {
      live = false;
    };
  }, [open, flush, row?.rowNo, revision, ready?.id]);

  // A new outcome takes focus (the result note); editing the addresses or the row clears it (D-122 (5)).
  useEffect(() => {
    if (outcome) note.current?.focus();
  }, [outcome]);
  const changeRow = (r: Row, first = false) => {
    setRow(r);
    setEdge({ first, last: false });
    setOutcome(null);
  };
  const rows = (query: string) => api<RecipientRowsPage>('GET', `/api/campaigns/${draft.id}/recipients/rows?${query}`).then((p) => p.rows);
  const step = async (dir: 'before' | 'after') => {
    if (!row) return;
    const [next] = await rows(`${dir}=${row.rowNo}&limit=1`).catch(() => []);
    if (!next) return setEdge((e) => (dir === 'before' ? { ...e, first: true } : { ...e, last: true }));
    setRow(next);
    setEdge({ first: false, last: false }); // whether there's one more that way is learned on the next press
    setOutcome(null);
  };

  const gate = testBlockers(blockers, usesFields);
  const loading = picking && !row && !problem; // without a preview the server picks the first row itself
  const blockedBy: string | null =
    flush === 'saving' ? 'Saving your changes.' : flush === 'failed' ? "We couldn't save your latest changes." : gate.length ? gate.map((b) => `${b.text}.`).join(' ') : loading ? 'Loading the first recipient.' : null;
  const count = new Set(addresses.map((a) => a.trim().toLowerCase()).filter(Boolean)).size || 1;
  const sentAll = outcome?.kind === 'sent' && outcome.result.failed.length === 0;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || blockedBy) return;
    const found: Record<number, string> = {};
    addresses.forEach((a, i) => {
      if (!a.trim()) found[i] = 'Enter an email address, or remove this field.';
      else if (!isEmail(a)) found[i] = 'Enter an email address in the format name@example.com.';
    });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first !== undefined) return document.getElementById(`pt-to-${first}`)?.focus();
    const to = [...new Set(addresses.map((a) => a.trim().toLowerCase()))];
    setBusy(true);
    setOutcome(null);
    try {
      const sent = await withSavedVersion((version) => api<TestSendResult>('POST', `/api/campaigns/${draft.id}/test-send`, { version, to, ...(row && { rowNo: row.rowNo }) }));
      localStorage.setItem(STORE + user.id, JSON.stringify(to));
      setLastTest({ status: 'current', sentAt: sent.sentAt, to: sent.sent, rowNo: sent.row?.rowNo ?? null });
      setOutcome({ kind: 'sent', result: sent });
      announce(sentLine(sent));
    } catch (err) {
      if (err instanceof ApiError && err.body.code === 'version_conflict') return onClose(); // the page's conflict banner takes over
      const byAddress = err instanceof ApiError && err.status === 400 ? addressErrors(addresses, to, (err.body as { fields?: FieldError[] }).fields ?? []) : {};
      const firstBad = Object.keys(byAddress)[0];
      if (firstBad !== undefined) {
        setErrors(byAddress);
        return document.getElementById(`pt-to-${firstBad}`)?.focus();
      }
      if (err instanceof ApiError && err.body.code === 'test_blocked') {
        // Something changed elsewhere (D-122 (4)): load it again; the note then names what blocks the test.
        await Promise.all([reload().catch(() => undefined), recipients.refresh()]);
        return;
      }
      if (err instanceof ApiError && err.body.code === 'rate_limited') {
        const b = err.body as unknown as { used: number; retryAt: number };
        setOutcome({ kind: 'limit', used: b.used, needed: to.length, retryAt: b.retryAt });
      } else setOutcome({ kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const editAddresses = (next: string[]) => {
    setAddresses(next);
    if (sentAll) setOutcome(null);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-labelledby="pt-h"
        aria-describedby="pt-d"
        className="flex max-h-[calc(100dvh-3rem)] w-[min(100%-2rem,64rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          // The row line, the live region for row changes; the title when the picker is hidden (D-122 (6)).
          (document.getElementById(picking ? 'row-now' : 'pt-h') as HTMLElement | null)?.focus();
        }}
      >
        <p className="sr-only" role="status">
          <span key={said.n}>{said.text}</span>
        </p>
        <header className="flex items-start justify-between gap-4 border-b border-border px-6 pt-6 pb-4 max-sm:px-4">
          <DialogHeader className="gap-1 text-left">
            <DialogTitle id="pt-h" tabIndex={-1}>
              Preview and test
            </DialogTitle>
            <DialogDescription id="pt-d">See the email as each recipient will get it, then send yourself a test.</DialogDescription>
            {picking && willReceive !== null && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {n(willReceive)} {willReceive === 1 ? 'recipient' : 'recipients'}
              </p>
            )}
          </DialogHeader>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </header>

        {/* DOM order picker, test, letter (D-123 R4); wide, the letter sits left across both rows. */}
        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_20rem] md:[grid-template-areas:'picker_test'_'letter_test']">
          <section aria-labelledby="pv-h" className="grid content-start gap-3 bg-muted px-6 pt-5 max-sm:px-4 md:[grid-area:picker]">
            <h3 id="pv-h" className="sr-only">
              Preview
            </h3>
            {picking && (
              <RecipientPicker
                row={row}
                saving={flush === 'saving'}
                edge={edge}
                step={step}
                find={(q) => rows(`q=${encodeURIComponent(q)}&limit=20`).then((r) => r.filter((x) => x.receives))}
                choose={(r) => changeRow(r)}
                announce={announce}
              />
            )}
          </section>

          <section aria-labelledby="test-h" className="grid content-start gap-4 border-border px-6 py-5 max-sm:px-4 md:border-l md:[grid-area:test] max-md:border-y">
            <div>
              <h3 id="test-h" className="text-lg font-semibold">
                Send a test to me
              </h3>
              <p className="text-sm text-muted-foreground">{testStatusLine(draft.lastTest)} It's sent only to the addresses below.</p>
            </div>
            <div ref={note} tabIndex={-1} className="empty:hidden focus:outline-none">
              {flush === 'failed' ? (
                <Alert variant="danger" role="alert">
                  <CircleAlertIcon aria-hidden="true" />
                  <AlertDescription className="space-y-1">
                    <p className="font-semibold">We couldn't save your latest changes, so nothing was sent.</p>
                    <p>Check your connection, then try again. The preview shows your last saved version.</p>
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={saveFirst}>
                      Try again
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : outcome ? (
                <OutcomeNote outcome={outcome} contactUrl={contactUrl} />
              ) : (
                <GateNote gate={gate} picking={picking} hasFile={!!ready} usesFields={usesFields} />
              )}
            </div>
            <form noValidate onSubmit={(e) => void send(e)} className="grid gap-4">
              <fieldset className="grid gap-2" aria-describedby="pt-to-hint">
                <legend className="font-semibold">Send the test to</legend>
                <p id="pt-to-hint" className="text-sm text-muted-foreground">
                  Up to {TEST_SEND_MAX_ADDRESSES} email addresses. We remember them on this browser.
                </p>
                {addresses.map((value, i) => (
                  <div key={i} className="grid gap-1">
                    <label htmlFor={`pt-to-${i}`} className="text-sm">
                      Address {i + 1}
                    </label>
                    {errors[i] && (
                      <p id={`pt-to-${i}-error`} className="flex items-start gap-1.5 text-sm font-semibold text-danger">
                        <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        {errors[i]}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <Input
                        id={`pt-to-${i}`}
                        type="email"
                        autoComplete={i === 0 ? 'email' : 'off'}
                        value={value}
                        onChange={(e) => editAddresses(addresses.map((a, j) => (j === i ? e.target.value : a)))}
                        aria-invalid={errors[i] ? true : undefined}
                        aria-describedby={`${errors[i] ? `pt-to-${i}-error ` : ''}pt-to-hint`}
                      />
                      {i > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Remove address ${i + 1}`}
                          onClick={() => {
                            editAddresses(addresses.filter((_, j) => j !== i));
                            setErrors({});
                            requestAnimationFrame(() => document.getElementById(`pt-to-${i - 1}`)?.focus());
                          }}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {addresses.length < TEST_SEND_MAX_ADDRESSES ? (
                  !busy && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="justify-self-start"
                      onClick={() => {
                        editAddresses([...addresses, '']);
                        requestAnimationFrame(() => document.getElementById(`pt-to-${addresses.length}`)?.focus());
                      }}
                    >
                      <PlusIcon aria-hidden="true" />
                      Add another address
                    </Button>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">You've added {TEST_SEND_MAX_ADDRESSES} addresses, the most for one test.</p>
                )}
              </fieldset>
              <div className="border-t border-border pt-3">
                {sentAll ? (
                  <Button type="submit" variant="outline" className="w-full whitespace-normal">
                    Send another test
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    className="w-full whitespace-normal"
                    unavailable={!!blockedBy}
                    aria-disabled={busy || !!blockedBy || undefined}
                    aria-describedby={blockedBy ? 'pt-block' : undefined}
                  >
                    {busy ? <Spinner /> : <SendIcon aria-hidden="true" />}
                    {busy ? 'Sending test…' : sendLabel(picking || ready ? (row?.rowNo ?? null) : null, count)}
                  </Button>
                )}
                {blockedBy && (
                  <p id="pt-block" className="sr-only">
                    {blockedBy}
                  </p>
                )}
              </div>
            </form>
          </section>

          <div className="bg-muted px-6 pt-1 pb-6 max-sm:px-4 md:[grid-area:letter]">
            {empty ? (
              <p className="grid min-h-[18rem] place-items-center rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4 text-center text-muted-foreground">
                Your email will appear here as citizens will see it, once you write a subject and message.
              </p>
            ) : problem ? (
              <p className="rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4 text-muted-foreground">
                {problem === 'template'
                  ? 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}. The preview shows once it can be read.'
                  : "We couldn't load the preview. Close this and open it again to retry."}
              </p>
            ) : preview && flush !== 'saving' ? (
              <Letter
                fromName={message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : null}
                preview={preview}
                src={`/api/campaigns/${draft.id}/preview.html?${row ? `rowNo=${row.rowNo}&` : ''}v=${revision}`}
              />
            ) : (
              <div aria-hidden="true" className="grid min-h-[18rem] content-start gap-3 rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4">
                <span className="h-4 rounded bg-border" />
                <span className="h-4 rounded bg-border" />
                <span className="h-4 w-3/5 rounded bg-border" />
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function sentLine(r: TestSendResult): string {
  return `Test sent to ${join(r.sent)} at ${sgt(new Date(r.sentAt).getTime())}${r.row ? `, using row ${n(r.row.rowNo)} (${r.row.recipient})` : ''}.`;
}

/** The result of a send: sent and partial are status notes; the failures are alerts (D-123 (8)). */
function OutcomeNote({ outcome, contactUrl }: { outcome: Outcome; contactUrl: string | null | undefined }) {
  if (outcome.kind === 'sent') {
    const { result } = outcome;
    return (
      <Alert variant="success" role="status">
        <CircleCheckIcon aria-hidden="true" />
        <AlertDescription className="space-y-1">
          <p className="font-semibold">{sentLine(result)}</p>
          <p>It can take a minute to arrive. If you can't find it, check your junk folder.</p>
          {result.failed.length > 0 && (
            <p className="font-semibold text-danger">
              We couldn't send it to {join(result.failed.map((f) => f.to))}. Check {result.failed.length === 1 ? 'the address' : 'the addresses'} and try again.
            </p>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  if (outcome.kind === 'limit') {
    const room = TEST_SEND_LIMIT - outcome.used;
    const at = sgt(outcome.retryAt);
    return (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription className="space-y-1">
          <p className="font-semibold">You've reached the limit of {TEST_SEND_LIMIT} test emails an hour</p>
          {room > 0 ? (
            <p>
              You've sent {outcome.used} test emails in the last hour, and this test needs {outcome.needed}. The limit is {TEST_SEND_LIMIT} an hour, and each address counts as one.
              Nothing was sent this time. Remove {outcome.needed - room} {outcome.needed - room === 1 ? 'address' : 'addresses'}, or send this test at {at}.
            </p>
          ) : (
            <p>Each address counts as one test email. Nothing was sent this time. You can send this test at {at}.</p>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="danger" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription className="space-y-1">
        <p className="font-semibold">We couldn't send the test</p>
        <p>Nothing was sent. Try again in a few minutes. If it keeps happening, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.</p>
      </AlertDescription>
    </Alert>
  );
}

/**
 * Why a test can't be sent yet, or that it can without a file (preview-test.html nofile, missing, nobody,
 * blocked, nofields). Problems with the file are alerts; the rest are plain info notes (D-123 (8)).
 */
function GateNote({ gate, picking, hasFile, usesFields }: { gate: Blocker[]; picking: boolean; hasFile: boolean; usesFields: boolean }) {
  const missing = gate.filter((b) => b.section === 'to' && b.kind === 'fix' && b.text.startsWith('Message uses'));
  const nobody = gate.find((b) => b.section === 'to' && b.text.startsWith('Upload a different file'));
  if (nobody && !picking) {
    return (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription>
          <p className="font-semibold">{nobody.text}</p>
        </AlertDescription>
      </Alert>
    );
  }
  if (missing.length) {
    return (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription className="space-y-1">
          {missing.map((b) => (
            <p key={b.text} className="font-semibold">
              {b.text}
            </p>
          ))}
          <p>Add the column to your file and upload it again, or edit the message. You can't send a test until this is fixed.</p>
        </AlertDescription>
      </Alert>
    );
  }
  if (!hasFile && usesFields && gate.some((b) => b.section === 'to' && b.kind !== 'busy')) {
    return (
      <Alert>
        <InfoIcon aria-hidden="true" />
        <AlertDescription className="space-y-1">
          <p className="font-semibold">Add recipients first. Your message uses fields, so the test fills them from a recipient.</p>
          <p>Fields show as {'{{name}}'} until you add recipients.</p>
        </AlertDescription>
      </Alert>
    );
  }
  if (gate.length) {
    return (
      <Alert>
        <InfoIcon aria-hidden="true" />
        <AlertDescription className="space-y-1">
          {gate.map((b) => (
            <p key={b.text} className="font-semibold">
              {b.text}
            </p>
          ))}
          <p>You can send a test once this is done.</p>
        </AlertDescription>
      </Alert>
    );
  }
  if (!hasFile && !usesFields) {
    return (
      <Alert>
        <InfoIcon aria-hidden="true" />
        <AlertDescription>
          <p className="font-semibold">Your message has no fields to fill, so you can send a test before adding recipients.</p>
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}

/** Previous, the row line, Next, and Find (D-086 (4), D-119; "Row 2,940, lim.mei@…", D-122 (1)). */
function RecipientPicker({
  row,
  saving,
  edge,
  step,
  find,
  choose,
  announce,
}: {
  row: Row | null;
  saving: boolean;
  edge: { first: boolean; last: boolean };
  step: (dir: 'before' | 'after') => Promise<void>;
  find: (q: string) => Promise<RecipientRow[]>;
  choose: (r: Row) => void;
  announce: (text: string) => void;
}) {
  const [q, setQ] = useState('');
  const [matches, setMatches] = useState<{ term: string; rows: RecipientRow[] } | null>(null);
  const run = async (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    const found = await find(term).catch(() => []);
    setMatches({ term, rows: found });
    if (found[0]) choose(found[0]); // the first match is used at once
    announce(
      found.length
        ? `${found.length} ${found.length === 1 ? 'recipient matches' : 'recipients match'} "${term}". Using row ${n(found[0]!.rowNo)}.`
        : `No recipient matches "${term}".`,
    );
  };
  const { first, last } = edge;
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Button type="button" variant="outline" size="sm" aria-label="Previous recipient" unavailable={first || !row} aria-disabled={first || !row || undefined} aria-describedby={first ? 'pt-first' : undefined} onClick={() => row && !first && void step('before')}>
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <p id="row-now" tabIndex={-1} aria-live="polite" className="min-w-0 text-center break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {saving ? (
            'Saving your changes…'
          ) : row ? (
            <>
              <strong className="tabular-nums">Row {n(row.rowNo)}</strong>, {row.recipient}
            </>
          ) : (
            'Loading the first recipient…'
          )}
        </p>
        <Button type="button" variant="outline" size="sm" aria-label="Next recipient" unavailable={last || !row} aria-disabled={last || !row || undefined} aria-describedby={last ? 'pt-last' : undefined} onClick={() => row && !last && void step('after')}>
          <ChevronRightIcon aria-hidden="true" />
        </Button>
        <span id="pt-first" className="sr-only">
          This is the first recipient.
        </span>
        <span id="pt-last" className="sr-only">
          This is the last recipient.
        </span>
      </div>
      <form role="search" className="flex gap-2" onSubmit={(e) => void run(e)}>
        <label htmlFor="pt-find" className="sr-only">
          Find a recipient by email address or row number
        </label>
        <Input id="pt-find" type="search" placeholder="Row number or email address" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" variant="outline">
          <SearchIcon aria-hidden="true" />
          Find
        </Button>
      </form>
      {matches && (
        <>
          <p className="text-sm text-ink-soft">
            {matches.rows.length
              ? `${matches.rows.length} ${matches.rows.length === 1 ? 'recipient matches' : 'recipients match'} “${matches.term}”. Using row ${n(matches.rows[0]!.rowNo)}.`
              : `No recipient matches “${matches.term}”. Check the spelling, or enter a row number.`}
          </p>
          {matches.rows.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {matches.rows.map((r) => (
                <Button key={r.rowNo} type="button" variant="outline" size="sm" aria-pressed={row?.rowNo === r.rowNo} onClick={() => choose(r)}>
                  Row {n(r.rowNo)}, {r.recipient}
                </Button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
