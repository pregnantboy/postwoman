import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, PlusIcon, SearchIcon, SendIcon } from 'lucide-react';
import { TEST_SEND_LIMIT, TEST_SEND_MAX_ADDRESSES, type RecipientRow, type RecipientRowsPage, type TestSendResult } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api, ApiError, clock } from '../api.js';
import { useContactUrl } from '../contact.js';
import { isEmail } from './blockers.js';
import { useDraft } from './CampaignLayout.js';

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
                    {/* Breaks after underscores before mid-word (UX-39 L1). */}
                    <dt className="max-w-[12rem] break-words text-muted-foreground">
                      {f.split('_').map((part, i, all) => (
                        <Fragment key={i}>
                          {part}
                          {i < all.length - 1 && (
                            <>
                              _<wbr />
                            </>
                          )}
                        </Fragment>
                      ))}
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
