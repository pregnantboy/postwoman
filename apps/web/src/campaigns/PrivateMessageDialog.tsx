import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlertIcon, CircleCheckIcon, EyeIcon, InfoIcon } from 'lucide-react';
import { attributeFallbackFix, SINGPASS_MAX_ROWS, type FileState } from '@postwoman/contracts';
import { attributeFallback, emailTemplateClient } from '@postwoman/templating';
import { frameCsp, letter, sanitiseUnlocked } from '@postwoman/templating/unlock';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { api } from '../api.js';
import { RichTextEditor } from '../editor/RichTextEditor.js';
import { cancelUpload, startUpload, useUpload } from '../recipients/upload.js';
import { UploadZone } from '../recipients/UploadZone.js';
import { buildFile, checkRecords, type Checked, type Person, type RowProblem } from '../singpass/build.js';
import { parseCsv } from '../singpass/csv.js';
import { useDraft } from './CampaignLayout.js';
import { FieldChip } from './Envelope.js';

// "Private message and recipients" (S-144, UX-73 singpass.html b-write to b-uploading; ADR 0006 §1, §2). Message B is
// written here and filled per row in this tab; it is never saved as a template, so leaving loses it (b-leave). The
// officer's CSV never leaves the tab: only the built recipient,nric,message file is uploaded (b-preparing,
// b-uploading), and the To row then shows the server checking and encrypting. NRICs and FINs are never shown.

const n = (x: number) => x.toLocaleString('en');

type Phase = 'write' | 'preview' | 'preparing' | 'uploading' | 'leave';

export function PrivateMessageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, recipients, announce } = useDraft();
  const upload = useUpload(draft.id);
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [phase, setPhase] = useState<Phase>('write');
  const [row, setRow] = useState(0);
  const [prepared, setPrepared] = useState(0);
  const [built, setBuilt] = useState<{ kind: 'too-large'; problems: RowProblem[]; total: number } | { kind: 'too-big'; mb: number } | null>(null);
  const stop = useRef(false);
  const chooseButton = useRef<HTMLButtonElement>(null);

  // The private message's fields (without fallbacks, which need no column), or the parse error.
  const parsed = useMemo(() => {
    try {
      return { fields: emailTemplateClient.parseTemplate(body).variables.filter((f) => f !== 'recipient'), error: null };
    } catch (err) {
      return { fields: [], error: (err as Error).message.split('\n')[0]! };
    }
  }, [body]);
  const empty = !body.replace(/<[^>]*>/g, '').trim() && !/<img\b/i.test(body);
  // A fallback in a link or image address (D-160 (2)), as Message A's blocker (UX-73 `b-flag`).
  const fallback = useMemo(() => attributeFallback(body), [body]);
  const files = useFileHold(body, draft.filesOrigin);

  // The file is checked again whenever the message's fields change (a new {{field}} needs a column).
  useEffect(() => {
    if (!file) return setChecked(null);
    let live = true;
    void file.text().then((text) => live && setChecked(checkRecords(parseCsv(text), parsed.fields)));
    return () => void (live = false);
  }, [file, parsed.fields.join(',')]);

  // Leaving the tab while something is written asks first: nothing here is saved (b-leave).
  const dirty = !empty || !!file;
  useEffect(() => {
    if (!dirty || phase === 'uploading') return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty, phase]);

  const people: Person[] = checked?.kind === 'ready' ? checked.people : [];
  const fill = (params: Record<string, string>) => sanitiseUnlocked(emailTemplateClient.parseTemplate(body, params).tokens.join(''), draft.filesOrigin);
  // An uploaded image or attachment still being checked, or refused, holds the upload (UX-73 b-image-*, SA-70 M13a).
  const checking = files.find((f) => f.status === 'pending');
  const refused = files.find((f) => f.status !== 'pending' && f.status !== 'ready');
  const blocked = empty
    ? 'Write the private message first.'
    : parsed.error || fallback || refused
      ? 'Fix the private message first.'
      : checking
        ? `Wait for the virus check on ${checking.name}.`
        : !file ? 'Choose a recipients file first.' : checked?.kind !== 'ready' ? 'Fix the recipients file first.' : null;

  const close = () => (dirty && phase !== 'uploading' ? setPhase('leave') : onClose());

  async function send() {
    if (blocked || !file) return;
    stop.current = false;
    setBuilt(null);
    setPhase('preparing');
    announce(`Preparing ${n(people.length)} messages.`);
    const result = await buildFile(people, fill, file.name, setPrepared, () => stop.current);
    if (result.kind === 'stopped') return setPhase('write');
    if (result.kind !== 'file') {
      setBuilt(result);
      return setPhase('write');
    }
    setPhase('uploading');
    announce(`Uploading ${n(people.length)} messages.`);
    const done = await startUpload(draft.id, result.file, undefined, async () => {
      announce('Uploaded. Checking and encrypting.');
      await recipients.refresh();
    });
    if (done === 'imported') onClose();
    else setPhase('write');
  }

  const person = people[Math.min(row, people.length - 1)];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[56rem]">
        <DialogHeader>
          <DialogTitle>Private message and recipients</DialogTitle>
          <DialogDescription className="sr-only">The message only the person you name can open, and the file of who gets it.</DialogDescription>
        </DialogHeader>

        {phase === 'leave' && (
          <div role="alertdialog" aria-labelledby="leave-h" className="grid gap-4">
            <h3 id="leave-h" className="text-xl font-semibold">
              Leave and lose the private message?
            </h3>
            <p className="m-0">It isn’t saved until you upload.</p>
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={onClose}>
                Leave
              </Button>
              <Button type="button" size="lg" autoFocus onClick={() => setPhase('write')}>
                Stay
              </Button>
            </DialogFooter>
          </div>
        )}

        {phase === 'preparing' && (
          <Progress title={`Preparing ${n(people.length)} messages…`} value={prepared} max={people.length}>
            Filling in each person’s message on this computer: {n(prepared)} of {n(people.length)}. Keep this tab open. The upload starts next.
          </Progress>
        )}
        {phase === 'uploading' && (
          <Progress title={`Uploading ${n(people.length)} messages…`} value={upload?.kind === 'uploading' ? upload.pct : 100} max={100}>
            Keep this tab open until it’s done. Then Postman checks each row again and stores each message encrypted.
          </Progress>
        )}
        {(phase === 'preparing' || phase === 'uploading') && (
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => (phase === 'preparing' ? (stop.current = true) : cancelUpload(draft.id))}>
              Stop
            </Button>
          </DialogFooter>
        )}

        {phase === 'preview' && person && (
          <section aria-labelledby="pv-h" className="grid gap-3">
            <h3 id="pv-h" className="text-lg font-semibold">
              Shown only to the person in row {n(person.rowNo)}, after they log in with Singpass
            </h3>
            <iframe
              title={`Private message for row ${person.rowNo}`}
              sandbox=""
              srcDoc={letter(fill(person.params), location.origin, frameCsp(location.origin, draft.filesOrigin))}
              className="h-[28rem] w-full rounded-lg border border-border bg-background"
            />
            <p className="m-0 text-sm text-muted-foreground">After you upload, you can’t look at it again: only the person it’s for can open it.</p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRow(Math.max(0, row - 1))} aria-disabled={row === 0 || undefined}>
                Previous row
              </Button>
              <Button type="button" variant="outline" onClick={() => setRow(Math.min(people.length - 1, row + 1))} aria-disabled={row >= people.length - 1 || undefined}>
                Next row
              </Button>
              <Button type="button" onClick={() => setPhase('write')}>
                Done
              </Button>
            </DialogFooter>
          </section>
        )}

        <div hidden={phase !== 'write'} className="grid gap-6">
          <section aria-labelledby="pb-h" className="grid gap-2">
            <h3 id="pb-h" className="text-lg font-semibold">
              Private message
            </h3>
            <p className="m-0 text-sm text-muted-foreground">Only the person you name can open it, after logging in with Singpass.</p>
            <Alert>
              <InfoIcon aria-hidden="true" />
              <AlertDescription>
                Postman stores each person’s message encrypted and shows it only to them. <strong>Nothing here is saved until you upload.</strong> If you leave this page first, it’s gone.
              </AlertDescription>
            </Alert>
            <RichTextEditor campaignId={draft.id} value={body} onChange={setBody} labelledBy="pb-h" fields={checked?.kind === 'ready' ? checked.columns : []} describedBy={parsed.error ? 'pb-err' : undefined} />
            {checking && (
              <p className="m-0 text-sm" role="status">
                Checking {checking.name} for viruses…
              </p>
            )}
            {refused && (
              <p className="m-0 flex items-start gap-1.5 text-sm font-semibold text-danger" role="alert">
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {refused.status === 'infected' ? `${refused.name} has a virus. It was deleted. Remove or replace it.` : `${refused.name} can’t be used. Remove or replace it.`}
              </p>
            )}
            {fallback && (
              <p className="m-0 flex items-start gap-1.5 text-sm font-semibold text-danger">
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {attributeFallbackFix(fallback.fallback, fallback.place, fallback.label)}
              </p>
            )}
            {parsed.error && (
              <p id="pb-err" className="m-0 flex items-start gap-1.5 text-sm font-semibold text-danger">
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {parsed.error}
              </p>
            )}
          </section>

          <section aria-labelledby="rc-h" className="grid gap-3 border-t border-border pt-6">
            <h3 id="rc-h" className="text-lg font-semibold">
              Recipients and their NRIC or FIN
            </h3>
            <p className="m-0 rounded-md border border-border bg-muted p-3 text-sm text-muted-foreground">
              <strong>A mailing list</strong> isn’t available for Singpass-verified email: each row needs the person’s NRIC or FIN, and Postman doesn’t keep lists of them.
            </p>
            <p className="m-0">
              Columns needed: {['recipient', 'nric', ...parsed.fields].map((f) => <FieldChip key={f}>{f}</FieldChip>).reduce<React.ReactNode[]>((a, c) => (a.length ? [...a, ' ', c] : [c]), [])}
              <br />
              Name the column <code>nric</code> or <code>fin</code>. Use each person’s current number: someone who has become a PR has a new NRIC, and their old FIN won’t match their Singpass.
            </p>
            {file ? (
              <FileState file={file} checked={checked} built={built} onChoose={() => (setFile(null), setBuilt(null), requestAnimationFrame(() => chooseButton.current?.focus()))} />
            ) : (
              <>
                <UploadZone onFile={(f) => (setFile(f), setRow(0), setBuilt(null))} button={chooseButton} />
                <p className="m-0 text-sm text-muted-foreground">CSV, up to {n(SINGPASS_MAX_ROWS)} rows. It stays on this computer until you upload.</p>
              </>
            )}
          </section>

          {checked?.kind === 'ready' && (
            <section aria-labelledby="ck-h" className="grid gap-2 border-t border-border pt-6">
              <h3 id="ck-h" className="text-lg font-semibold">
                Check the private message
              </h3>
              <p className="m-0 text-sm text-muted-foreground">What each person sees after logging in. After you upload, you can’t look at it again: only the person it’s for can open it.</p>
              <div className="flex flex-wrap items-center gap-2">
                <NativeSelect aria-label="Row to preview" value={row} onChange={(e) => setRow(Number(e.target.value))} className="min-w-[18rem] flex-1">
                  {people.slice(0, 500).map((p, i) => (
                    <option key={p.rowNo} value={i}>
                      Row {p.rowNo}, {p.recipient}
                    </option>
                  ))}
                </NativeSelect>
                <Button type="button" variant="outline" size="sm" onClick={() => setRow(Math.max(0, row - 1))}>
                  Previous row
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setRow(Math.min(people.length - 1, row + 1))}>
                  Next row
                </Button>
              </div>
              <Button type="button" variant="outline" className="justify-self-start" onClick={() => setPhase('preview')} aria-disabled={!!parsed.error || empty || undefined}>
                <EyeIcon aria-hidden="true" />
                Preview row {person ? n(person.rowNo) : ''}
              </Button>
            </section>
          )}

          <DialogFooter className="items-end">
            <Button type="button" variant="outline" size="lg" onClick={close}>
              Cancel
            </Button>
            <div className="grid justify-items-end gap-1">
              {blocked && (
                <p id="up-why" className="m-0 text-sm font-semibold">
                  {blocked}
                </p>
              )}
              <Button type="button" size="lg" unavailable={!!blocked} aria-disabled={!!blocked || undefined} aria-describedby={blocked ? 'up-why' : undefined} onClick={send}>
                {checked?.kind === 'ready' ? `Upload ${n(people.length)} ${people.length === 1 ? 'message' : 'messages'}` : 'Upload'}
              </Button>
            </div>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Progress({ title, value, max, children }: { title: string; value: number; max: number; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 py-6" role="status">
      <p className="m-0 text-2xl font-semibold">{title}</p>
      <progress value={value} max={max || 1} aria-label={title} className="h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary" />
      <p className="m-0 max-w-[40rem]">{children}</p>
    </div>
  );
}

/** The chosen file's check, as one line and its problems (b-ready, b-errors, b-nocol, b-big, b-size). */
function FileState({ file, checked, built, onChoose }: { file: File; checked: Checked | null; built: { kind: 'too-large'; problems: RowProblem[]; total: number } | { kind: 'too-big'; mb: number } | null; onChoose: () => void }) {
  const problem = (text: React.ReactNode) => (
    <p role="alert" className="m-0 flex items-start gap-1.5 font-semibold text-danger">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
  const rows = (list: RowProblem[], total: number) => (
    <>
      {problem(`${n(total)} ${total === 1 ? 'row needs' : 'rows need'} fixing in ${file.name}. Fix ${total === 1 ? 'it' : 'them'} in your file and choose it again.`)}
      <ul className="m-0 grid gap-1 pl-5 text-sm">
        {list.map((p) => (
          <li key={p.rowNo}>
            Row {n(p.rowNo)} {p.email}: {p.why}.
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm text-muted-foreground">We don’t show NRICs or FINs here. Find each row in your file by its number.</p>
    </>
  );
  let body: React.ReactNode = <p className="m-0">Checking {file.name}…</p>;
  if (built?.kind === 'too-big') body = problem(`${file.name} is ${n(built.mb)} MB once each message is filled in. The limit is 200 MB. Delete unused columns, or split it into 2 files.`);
  else if (built?.kind === 'too-large') body = rows(built.problems, built.total);
  else if (checked?.kind === 'no-recipient') body = problem(`${file.name} has no recipient column. Rename the email column to recipient, then choose it again.`);
  else if (checked?.kind === 'no-nric') body = problem(`${file.name} has no nric or fin column. Name the column with each person’s NRIC or FIN nric or fin, then choose it again.`);
  else if (checked?.kind === 'too-many') body = problem(`${file.name} has ${n(checked.rows)} rows. Singpass-verified email takes up to ${n(SINGPASS_MAX_ROWS)}. Split it into smaller files, one campaign each.`);
  else if (checked?.kind === 'missing-fields') body = problem(<>The private message uses {checked.fields.map((f) => <FieldChip key={f}>{`{{${f}}}`}</FieldChip>)}, which {file.name} doesn’t have. Add the column, or take the field out of the message.</>);
  else if (checked?.kind === 'problems') body = checked.total ? rows(checked.problems, checked.total) : problem(`${file.name} has column names but no rows.`);
  else if (checked?.kind === 'ready') {
    body = (
      <>
        <p className="m-0 flex items-start gap-1.5">
          <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          <span>
            <strong>{file.name}</strong>: {n(checked.people.length)} {checked.people.length === 1 ? 'recipient' : 'recipients'}, each with an NRIC or FIN in the right format
          </span>
        </p>
        {checked.shared > 0 && (
          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              <strong>
                {n(checked.shared)} email {checked.shared === 1 ? 'address is' : 'addresses are'} on more than one row with a different NRIC or FIN
              </strong>
              , such as a shared family inbox. Each person gets their own email and can open only their own message.
            </AlertDescription>
          </Alert>
        )}
      </>
    );
  }
  return (
    <div className="grid gap-2">
      {body}
      <Button type="button" variant="link" className="justify-self-start px-0" onClick={onChoose}>
        Choose a different file
      </Button>
    </div>
  );
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const POLL_MS = 2_000; // as the editor's own scan poll

/**
 * The uploaded images and attachments the private message refers to, with their scan status, polled while any is
 * pending. Only their ids leave the tab, never the message (ADR 0006 §1). A file that isn't the officer's is not_found.
 */
function useFileHold(body: string, filesOrigin: string): { id: string; name: string; status: FileState['status'] | 'not_found' }[] {
  const ids = useMemo(() => {
    const found = new Set<string>();
    for (const m of body.matchAll(new RegExp(`${esc(filesOrigin)}/images/(${UUID})\\.(?:png|jpg|gif)`, 'g'))) found.add(m[1]!);
    for (const m of body.matchAll(new RegExp(`${esc(location.origin)}/a/(${UUID})`, 'g'))) found.add(m[1]!);
    return [...found];
  }, [body, filesOrigin]);
  const [states, setStates] = useState<{ id: string; name: string; status: FileState['status'] | 'not_found' }[]>([]);
  useEffect(() => {
    if (!ids.length) return setStates([]);
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      const got = await Promise.all(
        ids.map((id) => api<FileState>('GET', `/api/files/${id}`).then((f) => ({ id, name: f.name, status: f.status }), () => ({ id, name: 'An uploaded file', status: 'not_found' as const }))),
      );
      if (!live) return;
      setStates(got);
      if (got.some((f) => f.status === 'pending')) timer = setTimeout(load, POLL_MS);
    };
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ids.join(',')]);
  return states.filter((s) => ids.includes(s.id));
}
