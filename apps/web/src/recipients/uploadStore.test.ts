// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

// The upload store (D-118 (3)): progress and errors after the dialog closes, one upload per campaign.
const calls: [string, string][] = [];
let failSign: unknown = null;
/** When set, POST /imports waits for it, so a test can act while registration is in flight. */
let importsGate: Promise<void> | null = null;
vi.mock('../api.js', async (orig) => {
  const real = await orig<typeof import('../api.js')>();
  return {
    ...real,
    api: async (method: string, path: string) => {
      calls.push([method, path]);
      if (path.endsWith('/upload')) {
        if (failSign) throw failSign;
        return { url: 'https://s3/put', key: 'k' };
      }
      if (path.endsWith('/imports') && importsGate) await importsGate;
      return path.endsWith('/imports') ? { id: 42, filename: 'f.csv', status: 'processing' } : {};
    },
  };
});
const { ApiError } = await import('../api.js');
const { cancelUpload, focusIfInTo, rowError, startUpload, takeImported, uploadOf } = await import('./upload.js');

/** A PUT the test settles by hand, reporting progress through `progress`. */
function fakePut() {
  let settle!: (err?: unknown) => void;
  let progress!: (pct: number) => void;
  const put = (_url: string, _file: File, onProgress: (pct: number) => void) => {
    progress = onProgress;
    const done = new Promise<void>((resolve, reject) => (settle = (err) => (err ? reject(err) : resolve())));
    return { done, cancel: () => settle(new DOMException('cancelled', 'AbortError')) };
  };
  return { put, settle: (err?: unknown) => settle(err), progress: (pct: number) => progress(pct) };
}
const file = (name = 'flu.csv') => new File(['recipient\na@b.sg\n'], name);
const tick = () => new Promise((r) => setTimeout(r));

afterEach(() => {
  calls.length = 0;
  failSign = null;
  importsGate = null;
});

describe('startUpload', () => {
  it('shows progress, registers the import, then clears', async () => {
    const p = fakePut();
    const f = file();
    const done = startUpload(1, f, p.put);
    expect(uploadOf(1)).toEqual({ kind: 'uploading', file: f, pct: 0 });
    await tick();
    p.progress(60);
    expect(uploadOf(1)).toMatchObject({ kind: 'uploading', pct: 60 });
    p.settle();
    expect(await done).toBe('imported');
    expect(uploadOf(1)).toBeNull();
    expect(calls).toEqual([
      ['POST', '/api/campaigns/1/upload'],
      ['POST', '/api/campaigns/1/imports'],
    ]);
  });

  it.each([
    ['network', new Error('network'), 'network'],
    ['our side', new ApiError(500, { code: 'internal', message: '' }), 'server'],
    ['no rows', new ApiError(400, { code: 'empty_file', message: '' }), 'empty'],
  ])('a failure after the choice (%s) stays in the store for the To row', async (_, err, why) => {
    const p = fakePut();
    const done = startUpload(2, file(), p.put);
    await tick();
    p.settle(err);
    expect(await done).toBe('stopped');
    expect(uploadOf(2)).toMatchObject({ kind: 'stopped', why });
  });

  it('a signing failure is "our side"', async () => {
    failSign = new ApiError(503, { code: 'busy', message: '' });
    expect(await startUpload(3, file(), fakePut().put)).toBe('stopped');
    expect(uploadOf(3)).toMatchObject({ kind: 'stopped', why: 'server' });
  });

  it('Cancel upload clears it and registers nothing', async () => {
    const p = fakePut();
    const done = startUpload(4, file(), p.put);
    await tick();
    cancelUpload(4);
    expect(await done).toBe('cancelled');
    expect(uploadOf(4)).toBeNull();
    expect(calls.some(([, path]) => path.endsWith('/imports'))).toBe(false);
  });

  it('Cancel after the file reached S3 but before it was registered still registers nothing', async () => {
    const p = fakePut();
    const done = startUpload(8, file(), p.put);
    await tick();
    p.settle(); // the PUT finished; registration is the next step
    cancelUpload(8);
    expect(await done).toBe('cancelled');
    expect(uploadOf(8)).toBeNull();
    expect(calls.some(([, path]) => path.endsWith('/imports'))).toBe(false);
  });

  it('a new file replaces a running upload, and the old one settling never writes over it', async () => {
    const a = fakePut();
    const b = fakePut();
    const first = startUpload(5, file('old.csv'), a.put);
    await tick();
    const second = startUpload(5, file('new.csv'), b.put);
    expect(await first).toBe('cancelled');
    expect(uploadOf(5)).toMatchObject({ kind: 'uploading', file: { name: 'new.csv' } });
    await tick();
    b.settle();
    expect(await second).toBe('imported');
    expect(uploadOf(5)).toBeNull();
  });

  it('keeps the upload on the row until the recipients reload lands, so it never reads "Nobody yet." (SA-44)', async () => {
    const p = fakePut();
    let seen: unknown = 'not called';
    let finish!: () => void;
    const reloaded = new Promise<void>((r) => (finish = r));
    const done = startUpload(10, file(), p.put, async () => {
      seen = uploadOf(10)?.kind;
      await reloaded;
    });
    await tick();
    p.settle();
    await tick();
    expect(seen).toBe('registering');
    expect(uploadOf(10)?.kind).toBe('registering'); // still on the row, while the reload is in flight
    finish();
    expect(await done).toBe('imported');
    expect(uploadOf(10)).toBeNull();
  });

  it('once registration starts, Cancel does nothing and the row shows registering (D-128 (5))', async () => {
    let open!: () => void;
    importsGate = new Promise<void>((r) => (open = r));
    const p = fakePut();
    const done = startUpload(11, file(), p.put);
    await tick();
    p.settle();
    await tick();
    expect(uploadOf(11)?.kind).toBe('registering');
    cancelUpload(11); // too late: the import can't be taken back
    open();
    expect(await done).toBe('imported');
    expect(calls.some(([, path]) => path.endsWith('/imports'))).toBe(true);
  });

  it('remembers the import it registered, once, so the To row can say it was checked', async () => {
    const p = fakePut();
    const done = startUpload(9, file(), p.put);
    await tick();
    p.settle();
    await done;
    expect(takeImported(9, 41)).toBe(false); // another import
    expect(takeImported(9, 42)).toBe(true);
    expect(takeImported(9, 42)).toBe(false); // said once
  });

  it('campaigns are separate', async () => {
    const p = fakePut();
    void startUpload(6, file(), p.put);
    expect(uploadOf(7)).toBeNull();
    cancelUpload(6);
  });
});

describe('rowError (campaign-v4.html to-error-*)', () => {
  it.each([
    ['network', 'The upload of flu-oct.csv stopped. Check your connection, then upload it again.'],
    ['too_many_rows', "flu-oct.csv has more than 1,000,000 rows. That's the limit for one file. Split it into files of up to 1,000,000 rows each, and create a campaign for each file."],
    ['not_utf8', 'flu-oct.csv isn\'t saved as CSV UTF-8. In Excel, choose File > Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.'],
    ['malformed_csv', "We couldn't read flu-oct.csv. It may have a missing closing quote mark or a very long row. Open it in Excel, choose File > Save As > CSV UTF-8, then upload the new file."],
    ['no_rows', 'flu-oct.csv has no recipients. We found the column names but no rows under them. Check that you saved and picked the right file.'],
    ['empty', 'flu-oct.csv has no recipients. We found the column names but no rows under them. Check that you saved and picked the right file.'],
  ] as const)('%s', (why, text) => {
    expect(rowError('flu-oct.csv', why)).toEqual({ text });
  });

  it('our side, and any code it doesn\'t know, asks to contact us', () => {
    for (const why of ['server', 'internal', 'missing_file'] as const) expect(rowError('f.csv', why).contact).toBe(true);
  });

  it('names the columns it found when there is no recipient column', () => {
    expect(rowError('f.csv', 'no_recipient_column', ['email', 'name']).text).toContain('Your columns are: email, name.');
  });
});

describe('focusIfInTo (late errors)', () => {
  it('focuses the error only while focus is in the To row', () => {
    document.body.innerHTML = '<section id="sec-to" tabindex="-1"><button>Cancel upload</button><span id="err" tabindex="-1"></span></section><input id="subject">';
    const err = document.getElementById('err')!;
    document.getElementById('sec-to')!.focus(); // where choosing a file leaves focus
    focusIfInTo(err);
    expect(document.activeElement).toBe(err);

    document.querySelector('button')!.focus();
    focusIfInTo(err);
    expect(document.activeElement).toBe(err);

    document.getElementById('subject')!.focus(); // gone on to write the message
    focusIfInTo(err);
    expect(document.activeElement?.id).toBe('subject');
  });
});

describe('leftOutCount (D-008)', () => {
  it('counts repeated rows only when they are removed', async () => {
    const { leftOutCount } = await import('./Review.js');
    const c = { willReceive: 10, invalid: 3, duplicate: 2, unsubscribed: 1, blacklisted: 4 };
    expect(leftOutCount(c, false)).toBe(10);
    expect(leftOutCount(c, true)).toBe(8);
  });
});
