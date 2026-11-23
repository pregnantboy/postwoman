import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { CampaignRunStatus, RunCounts } from '@postwoman/contracts';
import { expect, test, type Page, type Route } from '@playwright/test';

// FE-98: Stop, Resume, the halt and the report on the status page (S-055, S-057, S-062; status.html UX-58 states,
// D-148), api mocked. Each state is checked for its words, focus and axe, and shot at 1280×720 and 320.
const dir = 'ux-review';
mkdirSync(dir, { recursive: true });

const T0 = new Date('2026-10-30T10:56:00+08:00').getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const MIN = 60_000;
const zero: RunCounts = { accepted: 0, delivered: 0, opened: 0, bounced: 0, complained: 0, rejected: 0, failed: 0, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0, unconfirmed: 0 };
const SENDING = { ...zero, delivered: 1180, accepted: 62, bounced: 6, unconfirmed: 2 }; // 3,562 not sent yet
const STOPPED = { ...zero, delivered: 1248, accepted: 6, unsent: 3550, bounced: 6, unconfirmed: 2 };
const HALTED = { ...zero, delivered: 210, accepted: 16, unsent: 4572, bounced: 14 };
const TOTAL = 4812;

type Over = Partial<CampaignRunStatus>;
function runOf(status: CampaignRunStatus['status'], counts: RunCounts, over: Over = {}): CampaignRunStatus {
  const counted = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    runId: 1, status, recipientCount: TOTAL, counts, problems: null, notFinished: TOTAL - counted, invalidAddresses: 0, startedAt: iso(T0), finishedAt: null, stoppedAt: null,
    canResume: false, canRetry: false, retryable: { failedOrUnsent: 0, unconfirmed: 0 }, halt: null, report: { until: null, deletedAt: null }, asOf: iso(T0 + 2 * MIN), ...over,
  };
}
const stoppingRun = () => runOf('stopping', { ...STOPPED, delivered: 1200, accepted: 54 }, { stoppedAt: iso(T0 + 2 * MIN) });
const stoppedRun = (over: Over = {}) =>
  runOf('stopped', STOPPED, { stoppedAt: iso(T0 + 2 * MIN), finishedAt: iso(T0 + 2 * MIN + 13_000), canResume: true, report: { until: '2026-11-29T02:58:13.000Z', deletedAt: null }, ...over });
const haltedRun = (finished: boolean) =>
  runOf('halted', HALTED, {
    stoppedAt: iso(T0 + 3 * MIN),
    asOf: iso(T0 + 3 * MIN + (finished ? 15_000 : 2_000)),
    halt: { hardBounces: 14, sent: 240 },
    ...(finished && { finishedAt: iso(T0 + 3 * MIN + 13_000), canResume: true, report: { until: '2026-11-29T02:59:13.000Z', deletedAt: null } }),
  });

/** Campaign 7 sent, the run answered from `state.run`; Stop and Resume answered by `state.stop` / `state.resume`. */
async function page7(page: Page, run: CampaignRunStatus) {
  const state = { run, posts: [] as string[], answer: { stop: 202, resume: 202 } as Record<string, number | 'abort'>, after: {} as Record<string, CampaignRunStatus> };
  await page.clock.install({ time: T0 + 2 * MIN });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'Flu jab reminder, Oct 2026', kind: 'standard', status: 'sending', version: 2, updatedAt: iso(T0),
        message: { fromName: 'Ministry of Health', subject: 'Your free flu jab is ready', previewText: null, bodyHtml: '<p>Dear Tan Ah Kow,</p>', replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg',
        lastTest: { status: 'none', sentAt: null, to: [], rowNo: null },
      },
    }),
  );
  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: { target: { type: 'import' }, ready: { id: 1, filename: 'flu-oct.csv', status: 'ready' }, pending: null, fields: [] } }));
  await page.route('/api/campaigns/7/recipients/review', (r) =>
    r.fulfill({ json: { importId: 1, filename: 'flu-oct.csv', rowCount: 5202, keepDuplicates: false, counts: { willReceive: TOTAL, invalid: 300, duplicate: 90, unsubscribed: 0, blacklisted: 0 }, fields: [], otherColumns: [], invalidRows: [], firstRows: [] } }),
  );
  await page.route('/api/campaigns/7/preview', (r) => r.fulfill({ json: { subject: 'Your free flu jab is ready', preheader: '', html: '', row: { rowNo: 2, recipient: 'tan.ah.kow@example.com' } } }));
  await page.route('/api/campaigns/7/preview.html?**', (r) => r.fulfill({ contentType: 'text/html', body: '<table><tr><td class="pw-body"><p>Dear Tan Ah Kow,</p></td></tr></table>' }));
  await page.route('/api/campaigns/7/run', (r) => r.fulfill({ json: state.run }));
  const control = (action: 'stop' | 'resume') => async (r: Route) => {
    state.posts.push(action);
    const answer = state.answer[action];
    if (answer === 'abort') return r.abort('connectionreset');
    if (answer === 202 && state.after[action]) state.run = state.after[action]!;
    return answer === 202 ? r.fulfill({ status: 202, json: state.run }) : r.fulfill({ status: answer, json: { code: answer === 409 ? 'already_finished' : 'internal_server', message: '' } });
  };
  await page.route('/api/campaigns/7/stop', control('stop'));
  await page.route('/api/campaigns/7/resume', control('resume'));
  await page.goto('/campaigns/7');
  await expect(page.locator('#run-h')).toBeVisible();
  return state;
}

const heading = (page: Page) => page.locator('#run-h');
const live = (page: Page) => page.locator('p[role="status"]').first();
const poll = (page: Page) => page.clock.fastForward(5_000);

async function axe(page: Page) {
  // A sheet fading in has text at part opacity, which axe reads as low contrast: wait for it to settle. A
  // cancelled animation's `finished` rejects (AbortError), so it counts as settled.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function shot(page: Page, name: string, { full = true } = {}) {
  await page.setViewportSize({ width: 1280, height: 720 });
  if (full) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${dir}/fe98-${name}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  await page.screenshot({ path: `${dir}/fe98-${name}-320.png`, fullPage: full });
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('Sending: Stop sending opens the sheet with Keep sending focused; Escape keeps sending, focus back on Stop', async ({ page }) => {
  await page7(page, runOf('running', SENDING));
  await expect(heading(page)).toHaveText('Sending: 1,250 of 4,812 done');
  await expect(page.getByRole('row', { name: 'Waiting to send 3,562', exact: true })).toBeVisible(); // UX-60: the report's word
  const stop = page.getByRole('button', { name: 'Stop sending' });
  await axe(page);
  await shot(page, 'sending');
  await stop.click();
  const sheet = page.getByRole('alertdialog', { name: 'Stop sending?' });
  await expect(sheet.getByRole('button', { name: 'Keep sending' })).toBeFocused();
  await expect(sheet).toHaveAccessibleDescription("Emails already sent can't be taken back. The rest are held until you resume.");
  await expect(sheet.getByRole('definition')).toHaveText(['Flu jab reminder, Oct 2026', '1,250 of 4,812']); // handed over so far, as the heading's "done"
  await axe(page);
  await shot(page, 'stop-confirm', { full: false });
  await page.emulateMedia({ forcedColors: 'active' });
  await shot(page, 'stop-confirm-forced', { full: false });
  await page.emulateMedia({ forcedColors: 'none' });
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(stop).toBeFocused();
});

test('"Not sent to" shows only with something in it; skipped rows are out of the Total (D-155 (3), UX-66)', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  const notSentTo = page.getByRole('table', { name: 'Not sent to' });
  await expect(notSentTo).toHaveCount(0);
  state.run = runOf('running', { ...SENDING, skippedUnsubscribed: 30 }, { invalidAddresses: 312 });
  await poll(page);
  await expect(notSentTo.getByRole('row')).toHaveText(['Invalid address312', 'Unsubscribed or bounced before30']);
  await expect(heading(page)).toHaveText('Sending: 1,250 of 4,782 done');
  await expect(page.getByRole('row', { name: 'Total 4,782', exact: true })).toBeVisible();
});

test('Stop → Stopping (focus on the heading, announced) → Stopped with Resume first and the report', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  state.after.stop = stoppingRun();
  await page.getByRole('button', { name: 'Stop sending' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Stop sending' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Stopping…');
  await expect(heading(page)).toBeFocused();
  await expect(live(page)).toHaveText('Stopping.');
  await expect(page.getByText('No new emails go out. Emails already handed over finish in a few seconds.')).toBeVisible();
  await expect(page.getByText('Stopping', { exact: true })).toBeVisible(); // the postmark
  await expect(page.getByRole('row', { name: 'Not sent 3,550', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume sending' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download report' })).toHaveCount(0);
  await axe(page);
  await shot(page, 'stopping');

  state.run = stoppedRun();
  await poll(page);
  await expect(heading(page)).toHaveText('Stopped: sent to 1,254 of 4,812');
  await expect(live(page)).toHaveText('Sending stopped. Sent to 1,254 of 4,812.');
  await expect(page.getByRole('row', { name: 'Failed 0', exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Total .*4,812$/ })).toBeVisible();
  // One primary: Resume sending; then Download report (status.html#stopped).
  const acts = [page.getByRole('button', { name: 'Resume sending' }), page.getByRole('link', { name: 'Download report' })];
  await expect(acts[0]!).toHaveClass(/bg-primary/);
  await expect(acts[1]!).toHaveAttribute('href', '/api/campaigns/7/report.csv');
  await expect(page.getByText('Available until 29 Nov 2026', { exact: true })).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Stopped' })).toBeVisible();
  await axe(page);
  await shot(page, 'stopped');
});

test('Stop fails with an answer: the sheet stays with the danger note focused and Try again; nothing changed', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  state.answer.stop = 500;
  await page.getByRole('button', { name: 'Stop sending' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Stop sending?' });
  await sheet.getByRole('button', { name: 'Stop sending' }).click();
  const note = sheet.getByRole('alert');
  await expect(note).toContainText("We couldn't stop sending. Sending carries on.");
  await expect(note).toBeFocused();
  await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
  await axe(page);
  await shot(page, 'stop-failed', { full: false });
  state.answer.stop = 202;
  state.after.stop = stoppingRun();
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(heading(page)).toHaveText('Stopping…');
  expect(state.posts).toEqual(['stop', 'stop']);
});

test('Stop with no reply: the sheet closes, the page refreshes and the note says so, focused (D-100 (1), FE-97 (b))', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  state.answer.stop = 'abort';
  state.after.stop = stoppingRun();
  await page.getByRole('button', { name: 'Stop sending' }).click();
  state.run = stoppingRun(); // it went through after all
  await page.getByRole('alertdialog').getByRole('button', { name: 'Stop sending' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  const note = page.locator('#run-noreply');
  await expect(note).toHaveText("We didn't hear back. Check the status below before trying again.");
  await expect(note).toBeFocused();
  await expect(heading(page)).toHaveText('Stopping…');
  await axe(page);
  await shot(page, 'stop-noreply');
});

test('a 409 race (the run finished first) closes the sheet and refreshes, with no error', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  state.answer.stop = 409;
  await page.getByRole('button', { name: 'Stop sending' }).click();
  state.run = runOf('done', { ...zero, delivered: TOTAL }, { finishedAt: iso(T0 + 2 * MIN), problems: false, report: { until: '2026-11-29T02:58:00.000Z', deletedAt: null } });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Stop sending' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Sent to 4,812 of 4,812');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download report' })).toBeVisible(); // Sent carries the report too
});

test('Resume: the send sheet envelope, To = not sent + failed, Left out and Skipped; then Starting with focus on the heading', async ({ page }) => {
  const state = await page7(page, stoppedRun({ counts: { ...STOPPED, failed: 0 } }));
  await page.getByRole('button', { name: 'Resume sending' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Resume sending?' });
  await expect(sheet.getByRole('button', { name: 'Go back' })).toBeFocused();
  await expect(sheet.getByText('3,550', { exact: false }).first()).toBeVisible();
  await expect(sheet.getByText('Everyone not sent yet, and emails that failed')).toBeVisible();
  await expect(sheet.getByRole('definition')).toContainText(['Flu jab reminder, Oct 2026', '1,254 already sent, and 2 unconfirmed (they may have arrived)', 'Anyone who unsubscribed, bounced or reported spam since sending started', 'Now']);
  await expect(sheet.getByText("Emails already sent can't be taken back. You can stop again.")).toBeVisible();
  await axe(page);
  await shot(page, 'resume-confirm', { full: false });

  state.answer.resume = 500;
  await sheet.getByRole('button', { name: 'Send to 3,550 recipients' }).click();
  await expect(sheet.getByRole('alert')).toContainText("We couldn't resume sending. Nothing was sent.");
  await expect(sheet.getByRole('alert')).toBeFocused();
  await shot(page, 'resume-failed', { full: false });

  state.answer.resume = 202;
  state.after.resume = runOf('materialising', { ...STOPPED, unsent: 0 }, { runId: 2, startedAt: iso(T0 + 5 * MIN) });
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(heading(page)).toHaveText('Starting…');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText('Sending begins in a few seconds. You can leave this page.')).toBeVisible();
});

test('Halting: why, what to do next, Download report primary, Resume unavailable with its reason; then Halted opens Resume', async ({ page }) => {
  const state = await page7(page, runOf('running', SENDING));
  state.run = haltedRun(false);
  await poll(page);
  await expect(heading(page)).toHaveText('Halted: too many emails bounced');
  await expect(live(page)).toHaveText('Sending halted: too many emails bounced.');
  await expect(page.getByText('14 of the first 240 emails bounced. That usually means old or mistyped addresses.')).toBeVisible();
  await expect(page.getByText('What to do next')).toBeVisible();
  await expect(page.getByText('Download the report and filter Status for Bounced.')).toBeVisible();
  await expect(page.getByText("If not, leave this campaign stopped and send a new campaign with a corrected file.", { exact: false })).toBeVisible(); // UX-60
  await expect(page.getByRole('link', { name: 'Download report' })).toHaveClass(/bg-primary/);
  const resume = page.getByRole('button', { name: 'Resume sending' });
  await expect(resume).toHaveAttribute('aria-disabled', 'true');
  await expect(resume).toHaveAccessibleDescription('You can resume in a few seconds, once the last emails finish.');
  await resume.dispatchEvent('click'); // unavailable: pressing it does nothing
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('term').filter({ hasText: 'Halted' })).toBeVisible();
  await axe(page);
  await shot(page, 'halting');
  // UX-59: the unavailable Resume shows its ring on keyboard focus (DESIGN.md: :focus on aria-disabled).
  await page.getByRole('link', { name: 'Download report' }).focus();
  await page.keyboard.press('Tab');
  await expect(resume).toBeFocused();
  await page.evaluate(() => document.activeElement?.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${dir}/fe98-halting-resume-focus-1280x720.png` });

  state.run = haltedRun(true);
  await poll(page);
  await expect(live(page)).toHaveText('You can resume sending now.');
  await expect(resume).not.toHaveAttribute('aria-disabled');
  await expect(resume).not.toHaveClass(/bg-primary/);
  await axe(page);
  await shot(page, 'halted');
  // Forced colours (D-138): the postmark ring, the warn note and Resume.
  await page.emulateMedia({ forcedColors: 'active' });
  await shot(page, 'halted-forced');
  await page.emulateMedia({ forcedColors: 'none' });
  await resume.click();
  await expect(page.getByRole('alertdialog', { name: 'Resume sending?' }).getByRole('button', { name: 'Send to 4,572 recipients' })).toBeVisible();
});

test('Download report: a plain link to the CSV; the page names the file while it downloads', async ({ page }) => {
  await page7(page, stoppedRun());
  await page.route('/api/campaigns/7/report.csv', (r) => r.fulfill({ contentType: 'text/csv', headers: { 'content-disposition': 'attachment; filename="r.csv"' }, body: 'Row\r\n' }));
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download report' }).click();
  await download;
  await expect(page.getByText(/^Downloading flu-jab-reminder-oct-2026-report-30-oct-2026-\d{4}\.csv\. A large file can take a minute\.$/)).toBeVisible();
  await expect(live(page)).toHaveText('Downloading the report.');
  await shot(page, 'report-downloading');
});

test('after 30 days: no Download or Resume, the deleted line, no row line on the letter', async ({ page }) => {
  await page7(page, stoppedRun({ canResume: false, report: { until: '2026-11-29T02:58:13.000Z', deletedAt: '2026-11-29T19:00:00.000Z' } }));
  await expect(page.getByText('The report and recipient details were deleted on 30 Nov 2026, 30 days after sending. The counts below stay.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download report' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resume sending' })).toHaveCount(0);
  await expect(page.getByText(/^Row \d/)).toHaveCount(0);
  await axe(page);
  await shot(page, 'report-deleted');
});
