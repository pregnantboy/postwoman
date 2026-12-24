import { expect, test, type Page } from '@playwright/test';

// FE-94 (SA-37 E7, D-102 (6)): the status page's polling pace, api mocked and the page's clock controlled.
// Every 5 s while Sending, every 60 s for 24 h after Sent, then never; paused while the tab is hidden and
// polled at once when it's shown. Pinned before S-055/S-057 add Stopping, Stopped and Halted (FE-98).

const T0 = new Date('2026-11-03T10:00:00+08:00').getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const counts = { accepted: 1, delivered: 0, opened: 0, bounced: 0, complained: 0, rejected: 0, failed: 0, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0, unconfirmed: 0 };

/** Campaign 7, sent; GET /run answers with `run.status` and `run.finishedAt`, `asOf` from the page clock unless set. Returns the run polls. */
async function sending(page: Page) {
  const run = { status: 'running' as 'running' | 'done' | 'stopping' | 'stopped', finishedAt: null as string | null, asOf: null as string | null, fail: false };
  const polls: number[] = [];
  await page.clock.install({ time: T0 - 1_000 });
  await page.clock.pauseAt(T0); // only runFor moves time, so each pace is exact
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'Flu jab reminder', kind: 'standard', status: 'sending', version: 2, updatedAt: iso(T0),
        message: { fromName: 'Ministry of Health', subject: 'Your flu jab', previewText: null, bodyHtml: '<p>Hello</p>', replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'tan_ah_kow@agency.gov.sg',
        lastTest: { status: 'none', sentAt: null, to: [], rowNo: null },
      },
    }),
  );
  await page.route('/api/campaigns/7/run', async (r) => {
    const now = await page.evaluate(() => Date.now());
    polls.push(now);
    if (run.fail) return r.fulfill({ status: 503, json: { code: 'unavailable', message: '' } });
    const done = run.status === 'done';
    const stopped = run.status === 'stopping' || run.status === 'stopped';
    const c = done ? { ...counts, accepted: 0, delivered: 3 } : stopped ? { ...counts, unsent: 2 } : counts;
    await r.fulfill({
      json: {
        runId: 1, status: run.status, recipientCount: 3, counts: c, problems: done ? false : null, notFinished: done || stopped ? 0 : 2, invalidAddresses: 0, startedAt: iso(T0),
        finishedAt: run.finishedAt, stoppedAt: stopped ? iso(T0) : null, canResume: run.status === 'stopped', halt: null,
        report: { until: run.finishedAt && iso(Date.parse(run.finishedAt) + 30 * 86_400_000), deletedAt: null }, asOf: run.asOf ?? iso(now),
      },
    });
  });
  await page.goto('/campaigns/7');
  await expect(page.getByRole('heading', { level: 2, name: 'Sending: 1 of 3 done' })).toBeVisible();
  return { run, polls };
}

/** After `ms` on the page clock, the run has been polled `n` times in all. */
async function after(page: Page, polls: number[], ms: number, n: number) {
  await page.clock.runFor(ms);
  await expect.poll(() => polls.length).toBe(n);
  await page.waitForTimeout(100); // and no extra one is on its way
  expect(polls).toHaveLength(n);
}

const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

test('every 5 s while Sending, every 60 s after Sent, and never once 24 h have passed since Sent', async ({ page }) => {
  const { run, polls } = await sending(page);
  expect(polls).toHaveLength(1);
  await after(page, polls, 4_900, 1);
  await after(page, polls, 100, 2);
  await after(page, polls, 5_000, 3);

  run.status = 'done';
  run.finishedAt = iso(T0 + 10_000);
  await after(page, polls, 5_000, 4);
  await expect(page.getByRole('heading', { level: 2, name: 'Sent to 3 of 3' })).toBeVisible();
  await after(page, polls, 59_000, 4);
  await after(page, polls, 1_000, 5);

  // The server's clock says more than 24 h since Sent: this answer is the last poll.
  run.asOf = iso(T0 + 10_000 + 24 * 3_600_000 + 1);
  await after(page, polls, 60_000, 6);
  await after(page, polls, 10 * 60_000, 6);
});

test('a hidden tab stops polling; showing it polls at once, then at the usual pace', async ({ page }) => {
  const { polls } = await sending(page);
  await setHidden(page, true);
  await after(page, polls, 60_000, 1);
  await setHidden(page, false);
  await expect.poll(() => polls.length).toBe(2);
  await after(page, polls, 5_000, 3);
});

test('Stopping polls every 5 s; once Stopped it slows to every 60 s, like Sent (FE-98)', async ({ page }) => {
  const { run, polls } = await sending(page);
  run.status = 'stopping';
  await after(page, polls, 5_000, 2);
  await expect(page.getByRole('heading', { level: 2, name: 'Stopping…' })).toBeVisible();
  await after(page, polls, 5_000, 3);
  run.status = 'stopped';
  run.finishedAt = iso(T0 + 10_000);
  await after(page, polls, 5_000, 4);
  await expect(page.getByRole('heading', { level: 2, name: 'Stopped: sent to 1 of 3' })).toBeVisible();
  await after(page, polls, 59_000, 4);
  await after(page, polls, 1_000, 5);
});

// FE-124: pinned before S-065 folds this state into the auto-update line.
test("a failed poll keeps the numbers and the 5 s pace; Refresh polls at once and clears it, then the pace goes on", async ({ page }) => {
  const { run, polls } = await sending(page);
  run.fail = true;
  await after(page, polls, 5_000, 2);
  const note = page.getByText(/^Couldn't refresh at .* Retrying…/);
  // The failed try's time, then the last good refresh's (UX-70 9c).
  await expect(note).toHaveText("Couldn't refresh at 10:00:05 am SGT. Showing numbers from 10:00:00 am SGT. Retrying…");
  await expect(page.locator('p[role="status"]').first()).toHaveText("Couldn't refresh. Retrying.");
  await expect(page.getByRole('heading', { level: 2, name: 'Sending: 1 of 3 done' })).toBeVisible();
  await after(page, polls, 5_000, 3);

  run.fail = false;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect.poll(() => polls.length).toBe(4);
  await expect(note).toBeHidden();
  await after(page, polls, 4_900, 4);
  await after(page, polls, 100, 5);
});

// S-064 (UX-75, D-198): the postie rides the bar only while sending is moving; it can be paused (WCAG 2.2.2), and
// reduced motion and a failed refresh show the still drawing. Once Sent, he holds up the letter instead (S-169).
const rider = (page: Page) => page.locator('.rider-art img');
const shown = (page: Page) => rider(page).evaluate((img: HTMLImageElement) => img.currentSrc.split('/').pop()!);
const MOVING = /^ride-loop-[\w-]+\.svg$/;
const STILL = /^ride-loop-still-[\w-]+\.svg$/;

test('S-064: the loop rides while Sending; Pause swaps in the still, keeps focus and lasts the session; Sent has no rider', async ({ page }) => {
  const { run, polls } = await sending(page);
  await expect.poll(() => shown(page)).toMatch(MOVING);
  const toggle = page.getByRole('button', { name: 'Pause animation' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  const play = page.getByRole('button', { name: 'Play animation' });
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(play).toBeFocused();
  await expect.poll(() => shown(page)).toMatch(STILL);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible();
  await expect.poll(() => shown(page)).toMatch(STILL);
  await page.getByRole('button', { name: 'Play animation' }).click();
  await expect.poll(() => shown(page)).toMatch(MOVING);

  run.status = 'done';
  run.finishedAt = iso(T0 + 10_000);
  await after(page, polls, 5_000, polls.length + 1);
  await expect(page.getByRole('heading', { level: 2, name: 'Sent to 3 of 3' })).toBeVisible();
  await expect(rider(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /animation$/ })).toHaveCount(0);
  // The tilted letter stays inside the page at 320 px.
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('S-064: under reduced motion the still shows and there is nothing to pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sending(page);
  await expect.poll(() => shown(page)).toMatch(STILL);
  await expect(page.getByRole('button', { name: /animation$/ })).toHaveCount(0);
  await expect(page.locator('.rider-art')).toHaveAttribute('aria-hidden', 'true');
});

test("S-064: a failed refresh stops the loop until a refresh works (9c)", async ({ page }) => {
  const { run, polls } = await sending(page);
  await expect.poll(() => shown(page)).toMatch(MOVING);
  run.fail = true;
  await after(page, polls, 5_000, 2);
  await expect.poll(() => shown(page)).toMatch(STILL);
  run.fail = false;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect.poll(() => shown(page)).toMatch(MOVING);
});

test('S-169: the stamp is cancelled only once Sent, and the first result shows at 1280x800', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { run, polls } = await sending(page);
  const stamp = page.locator('.frank .stamp');
  await expect(stamp).toBeVisible();
  await expect(stamp).not.toHaveAttribute('data-cancelled');
  run.status = 'done';
  run.finishedAt = iso(T0 + 10_000);
  await after(page, polls, 5_000, 2);
  await expect(stamp).toHaveAttribute('data-cancelled');
  await expect(page.getByRole('rowheader', { name: 'Delivered' })).toBeInViewport({ ratio: 1 });
});

test('the envelope drops its "from" line when the file name is unknown, and names the file when it is', async ({ page }) => {
  await sending(page); // the recipients requests answer 404 here
  const to = page.getByRole('region', { name: 'What you sent' }).first();
  await expect(to).toContainText('3 recipients');
  await expect(to).not.toContainText('undefined');
  await expect(to).not.toContainText(/\bfrom\b/);

  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: { target: { type: 'import' }, ready: { id: 1, filename: 'flu-oct.csv', status: 'ready' }, pending: null, fields: [] } }));
  await page.route('/api/campaigns/7/recipients/review', (r) =>
    r.fulfill({ json: { importId: 1, filename: 'flu-oct.csv', rowCount: 3, keepDuplicates: false, counts: { willReceive: 3, invalid: 0, duplicate: 0, unsubscribed: 0, blacklisted: 0 }, fields: [], otherColumns: [], invalidRows: [], firstRows: [] } }),
  );
  await page.reload();
  await expect(to).toContainText('from flu-oct.csv');
});

// S-065 (UX-70): one line under the run says the page updates itself and when it last did, with Refresh.
const sync = (page: Page) => page.getByText(/Updates every/);

test('S-065: the sync line says the pace: every 5 seconds while Sending, every minute after Sent, gone after 24 h', async ({ page }) => {
  const { run, polls } = await sending(page);
  await expect(sync(page)).toHaveText('Updates every 5 seconds. Updated 10:00:00 am SGT');
  await after(page, polls, 5_000, 2);
  await expect(sync(page)).toHaveText('Updates every 5 seconds. Updated 10:00:05 am SGT');
  await expect(page.getByRole('term').filter({ hasText: 'Updated' }), 'the time is said once').toHaveCount(0);

  run.status = 'done';
  run.finishedAt = iso(T0 + 10_000);
  await after(page, polls, 5_000, 3);
  await expect(sync(page)).toHaveText('Results can take a few hours to arrive. Updates every minute. Updated 10:00:10 am SGT');
  await expect(page.getByText('numbers may still change')).toHaveCount(0);

  run.asOf = iso(T0 + 10_000 + 24 * 3_600_000 + 1);
  await after(page, polls, 60_000, 4);
  await expect(sync(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(0);
});

test('S-065: Refresh polls at once; Refreshing… keeps focus, ignores clicks, is silent, and the ride keeps moving', async ({ page }) => {
  const { polls } = await sending(page);
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.route('/api/campaigns/7/run', async (r) => (await held, r.fallback()));
  const button = page.getByRole('button', { name: 'Refresh', exact: true });
  await button.click();
  const busy = page.getByRole('button', { name: 'Refreshing…' });
  await expect(busy).toHaveAttribute('aria-disabled', 'true');
  await expect(busy).toBeFocused();
  await busy.click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled
  await expect.poll(() => shown(page)).toMatch(MOVING);
  release();
  await expect(button).toBeFocused();
  await expect.poll(() => polls.length).toBe(2); // the one Refresh, not the ignored click
  await expect(page.locator('p[role="status"]').first()).toHaveText('');
});
