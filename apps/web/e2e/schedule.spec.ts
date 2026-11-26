import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { CampaignRunStatus, RecipientsReview, RecipientsState } from '@postwoman/contracts';
import { expect, test, type Page } from '@playwright/test';

// FE-110: schedule, change time and cancel (S-054; confirm.html when-*, status.html scheduled, reschedule,
// cancel-*; SA-60 §4-§6, D-155 (2)), api mocked and the page clock pinned. Each state is checked for its words,
// focus and axe, and shot at 1280×720 and 320 into ux-review/ (SCREENSHOTS=1).

const T0 = Date.parse('2026-11-19T10:52:30+08:00'); // Thu 19 Nov 2026, 10:52:30 am SGT
const iso = (ms: number) => new Date(ms).toISOString();
const NINE_TOMORROW = Date.parse('2026-11-20T09:00:00+08:00');

const RECIPIENTS: RecipientsState = {
  target: { type: 'import' },
  ready: { id: 1, filename: 'flu-oct.csv', status: 'ready', rowCount: 5202, error: null, columns: ['recipient', 'name'], emptyCounts: {}, createdAt: iso(T0 - 3_600_000) },
  pending: null,
  fields: [],
};
const REVIEW: RecipientsReview = {
  importId: 1, listId: null, filename: 'flu-oct.csv', rowCount: 5202, keepDuplicates: false,
  counts: { willReceive: 4812, invalid: 300, duplicate: 90, unsubscribed: 0, blacklisted: 0 }, fields: [], otherColumns: [], invalidRows: [], firstRows: [],
};
// A list campaign (from fullstack-engineer-2's lists.spec.ts `onList`, `listReview`).
const ON_LIST: RecipientsState = { target: { type: 'list', listId: 1, name: 'Flu jab reminders', memberCount: 4812, deleted: false, columns: ['recipient', 'name'] }, ready: null, pending: null, fields: [] };
const LIST_REVIEW: RecipientsReview = {
  importId: 0, listId: 1, filename: 'Flu jab reminders', rowCount: 4812, keepDuplicates: false,
  counts: { willReceive: 4782, invalid: 0, duplicate: 0, unsubscribed: 27, blacklisted: 3 }, fields: [], otherColumns: [], invalidRows: [], firstRows: [],
};
const run = (over: Partial<CampaignRunStatus> = {}): CampaignRunStatus => ({
  runId: 1, status: 'materialising', recipientCount: 0, notFinished: 0, invalidAddresses: 300, problems: null, startedAt: iso(NINE_TOMORROW), finishedAt: null, stoppedAt: null,
  canResume: false, canRetry: false, retryable: { failedOrUnsent: 0, unconfirmed: 0 }, halt: null, report: { until: null, deletedAt: null }, asOf: iso(NINE_TOMORROW),
  counts: { accepted: 0, delivered: 0, opened: 0, bounced: 0, complained: 0, rejected: 0, failed: 0, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0, unconfirmed: 0 },
  ...over,
});

/** Campaign 7 as `state.status`; the schedule routes answer from `state.answer`. Returns the state and every request body. */
async function campaign(page: Page, status: 'draft' | 'scheduled' | 'sending', scheduledAt: number | null = null, { list = false } = {}) {
  const state = { status, scheduledAt, answer: 200 as number | string, calls: [] as { method: string; path: string; body: unknown }[], gets: 0, run: run() };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install({ time: T0 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) => {
    state.gets++;
    return r.fulfill({
      json: {
        id: 7, name: 'Flu jab reminder, Oct 2026', kind: 'standard', status: state.status, version: 2, updatedAt: iso(T0), scheduledAt: state.scheduledAt && iso(state.scheduledAt),
        message: { fromName: 'Ministry of Health', subject: 'Your free flu jab is ready', previewText: null, bodyHtml: '<p>Dear Tan Ah Kow,</p>', replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg',
        lastTest: { status: 'current', sentAt: iso(T0 - 600_000), to: ['officer@example.gov.sg'], rowNo: 2 },
      },
    });
  });
  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: list ? ON_LIST : RECIPIENTS }));
  await page.route('/api/campaigns/7/recipients/review', (r) => r.fulfill({ json: list ? LIST_REVIEW : REVIEW }));
  await page.route('/api/campaigns/7/preview', (r) => r.fulfill({ json: { subject: 'Your free flu jab is ready', preheader: '', html: '', row: { rowNo: 2, recipient: 'tan.ah.kow@example.com' } } }));
  await page.route('/api/campaigns/7/preview.html?**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>Dear Tan Ah Kow,</p>' }));
  await page.route('/api/campaigns/7/run', (r) => (state.status === 'sending' ? r.fulfill({ json: state.run }) : r.fulfill({ status: 404, json: { code: 'not_found', message: '' } })));
  await page.route('/api/campaigns/7/schedule', async (r) => {
    const method = r.request().method();
    const body = r.request().postDataJSON() as { scheduledAt?: string } | null;
    state.calls.push({ method, path: 'schedule', body });
    const a = state.answer;
    if (a === 'abort') return r.abort('connectionreset');
    if (typeof a === 'string') return r.fulfill({ status: a === 'schedule_in_past' ? 400 : 409, json: { code: a, message: '', status: a === 'already_started' ? 'sending' : 'draft' } });
    if (a !== 200) return r.fulfill({ status: a, json: { code: 'internal_server', message: '' } });
    if (method === 'DELETE') {
      state.status = 'draft';
      state.scheduledAt = null;
      return r.fulfill({ json: { status: 'draft', version: 2 } });
    }
    state.status = 'scheduled';
    state.scheduledAt = Date.parse(body!.scheduledAt!);
    return r.fulfill({ json: { status: 'scheduled', scheduledAt: iso(state.scheduledAt) } });
  });
  await page.goto('/campaigns/7');
  return state;
}

async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function shot(page: Page, name: string) {
  await axe(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  if (process.env.SCREENSHOTS) {
    mkdirSync('ux-review', { recursive: true });
    await page.screenshot({ path: `ux-review/fe110-${name}-320.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `ux-review/fe110-${name}-1280.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

const heading = (page: Page) => page.locator('#run-h');

test('the send sheet schedules at a time read as SGT: the stamp, the line, the button; past and empty are refused without a request', async ({ page }) => {
  const state = await campaign(page, 'draft');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Send this campaign?' });
  await expect(sheet.getByRole('radio', { name: 'Now' })).toBeChecked();
  await expect(sheet.getByText("Emails already sent can't be taken back. You can stop the rest.")).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Send to 4,812 recipients' })).toBeVisible();
  await shot(page, 'confirm-now');

  await sheet.getByRole('radio', { name: 'At a time I choose' }).check();
  // Starts at the next whole hour, in SGT whatever the browser's zone.
  await expect(sheet.getByLabel('Date')).toHaveValue('2026-11-19');
  await expect(sheet.getByLabel('Time (SGT)')).toHaveValue('11:00');
  await expect(sheet.getByLabel('Date')).toHaveAttribute('min', '2026-11-19');
  await expect(sheet.getByLabel('Date')).toHaveAttribute('max', '2027-11-19');
  await sheet.getByLabel('Date').fill('2026-11-20');
  await sheet.getByLabel('Time (SGT)').fill('09:00');
  await expect(sheet.getByRole('status')).toHaveText('Starts Fri 20 Nov 2026, 9:00 am SGT, in 22 hours.');
  await expect(sheet.getByText('You can change the time or cancel until it starts.')).toBeVisible();
  const schedule = sheet.getByRole('button', { name: 'Schedule for 4,812 recipients' });
  await shot(page, 'when-later');
  // UX-65 P1: at 320 the footer's buttons stay inside the sheet's padding.
  await page.setViewportSize({ width: 320, height: 720 });
  const box = (await sheet.boundingBox())!;
  for (const b of [schedule, sheet.getByRole('button', { name: 'Go back' })]) {
    const r = (await b.boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(box.x);
    expect(r.x + r.width).toBeLessThanOrEqual(box.x + box.width);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  await sheet.getByLabel('Date').fill('2026-11-19');
  await sheet.getByLabel('Time (SGT)').fill('08:00');
  await schedule.click();
  await expect(sheet.getByText('Choose a time after 10:52 am SGT today.')).toBeVisible();
  await expect(sheet.getByLabel('Date')).toBeFocused();
  await expect(sheet.getByLabel('Date')).toHaveAttribute('aria-invalid', 'true');
  await shot(page, 'when-past');
  await sheet.getByLabel('Date').fill('');
  await schedule.click();
  await expect(sheet.getByText('Enter a date and a time.')).toBeVisible();
  await sheet.getByLabel('Date').fill('2028-01-01');
  await sheet.getByLabel('Time (SGT)').fill('09:00');
  await schedule.click();
  await expect(sheet.getByText('Choose a date before 19 Nov 2027.')).toBeVisible();
  expect(state.calls).toEqual([]);

  // The server's clock decides: a time that passed while the sheet was open gets the same error.
  await sheet.getByLabel('Date').fill('2026-11-20');
  state.answer = 'schedule_in_past';
  await schedule.click();
  await expect(sheet.getByText('Choose a time after 10:52 am SGT today.')).toBeVisible();

  state.answer = 'abort';
  await schedule.click();
  await expect(sheet.getByText("We didn't hear back, so we don't know if it was scheduled.")).toBeVisible();
  await expect(sheet.getByText("Try again. It won't be scheduled twice.")).toBeVisible();

  state.answer = 500;
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet.getByText("We couldn't schedule this campaign. Nothing was scheduled.")).toBeVisible();
  await expect(sheet.getByText('Try again in a minute.')).toBeVisible();
  await expect(sheet.getByText('Choose a time after')).toHaveCount(0);
  await expect(sheet.getByRole('status')).toHaveText('Starts Fri 20 Nov 2026, 9:00 am SGT, in 22 hours.');
  await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
  await shot(page, 'schedule-error');

  state.answer = 200;
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet).toHaveCount(0);
  expect(state.calls.at(-1)).toEqual({ method: 'POST', path: 'schedule', body: { version: 2, scheduledAt: '2026-11-20T09:00:00+08:00' } });
  await expect(heading(page)).toHaveText('Scheduled for Fri 20 Nov 2026, 9:00 am SGT');
  await expect(heading(page)).toBeFocused();
});

test('a scheduled campaign: its time, Change time with the past refused, Cancel back to draft with the announcement', async ({ page }) => {
  const state = await campaign(page, 'scheduled', NINE_TOMORROW);
  await expect(heading(page)).toHaveText('Scheduled for Fri 20 Nov 2026, 9:00 am SGT');
  await expect(page.getByText('To edit the email, cancel the schedule first.')).toBeVisible();
  await expect(page.getByText('Status: Scheduled')).toBeAttached(); // the postmark
  await expect(page.getByRole('complementary', { name: 'Details' })).toHaveCount(0); // the time once in the postmark, once in the heading (UX-66)
  await expect(page.getByText('Row 2', { exact: true })).toBeVisible();
  await shot(page, 'scheduled');
  // UX-65 question 6: the letter renders at 320 too, loaded at that width.
  await page.setViewportSize({ width: 320, height: 900 });
  await page.reload();
  await expect(page.frameLocator('iframe[title="Email preview"]').getByText('Dear Tan Ah Kow,')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole('button', { name: 'Change time' }).click();
  const change = page.getByRole('alertdialog', { name: 'Change the send time' });
  await expect(change.getByRole('button', { name: 'Go back' })).toBeFocused();
  await expect(change).toContainText('Flu jab reminder, Oct 2026. Now Fri 20 Nov 2026, 9:00 am SGT.');
  await expect(change.getByLabel('Date')).toHaveValue('2026-11-20');
  await change.getByLabel('Date').fill('2026-11-21');
  await change.getByLabel('Time (SGT)').fill('08:30');
  await expect(change.getByRole('status')).toHaveText('Starts Sat 21 Nov 2026, 8:30 am SGT, in 1 day.');
  await shot(page, 'reschedule');
  await change.getByLabel('Date').fill('2026-11-19');
  await change.getByLabel('Time (SGT)').fill('08:00');
  await change.getByRole('button', { name: 'Save new time' }).click();
  await expect(change.getByText('Choose a time after 10:52 am SGT today.')).toBeVisible();
  await expect(change.getByLabel('Date')).toBeFocused();
  await shot(page, 'reschedule-past');
  await change.getByLabel('Date').fill('2026-11-21');
  await change.getByLabel('Time (SGT)').fill('08:30');
  await change.getByRole('button', { name: 'Save new time' }).click();
  await expect(change).toHaveCount(0);
  expect(state.calls).toEqual([{ method: 'PUT', path: 'schedule', body: { scheduledAt: '2026-11-21T08:30:00+08:00' } }]);
  await expect(heading(page)).toHaveText('Scheduled for Sat 21 Nov 2026, 8:30 am SGT');
  await expect(heading(page)).toBeFocused();

  await page.getByRole('button', { name: 'Cancel schedule' }).click();
  const cancel = page.getByRole('alertdialog', { name: 'Cancel the schedule?' });
  await expect(cancel.getByRole('button', { name: 'Keep the schedule' })).toBeFocused();
  await expect(cancel).toHaveAccessibleDescription("It won't send on Sat 21 Nov 2026, 8:30 am SGT. It goes back to draft.");
  await shot(page, 'cancel-confirm');
  state.answer = 503;
  await cancel.getByRole('button', { name: 'Cancel schedule' }).click();
  await expect(cancel.getByRole('alert')).toContainText("We couldn't cancel the schedule. It still sends on Sat 21 Nov 2026, 8:30 am SGT.");
  await expect(cancel.getByRole('alert')).toBeFocused();
  await shot(page, 'cancel-failed');
  state.answer = 200;
  await cancel.getByRole('button', { name: 'Try again' }).click();
  await expect(cancel).toHaveCount(0);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible(); // the compose window again
  await expect(page.locator('p[role="status"]').filter({ hasText: 'Schedule cancelled. This campaign is a draft again.' })).toBeAttached();
});

test('too late: a cancel or a new time after the start lands on Starting with its note focused; already cancelled lands on the draft', async ({ page }) => {
  const state = await campaign(page, 'scheduled', NINE_TOMORROW);
  state.answer = 'already_started';
  await page.getByRole('button', { name: 'Cancel schedule' }).click();
  state.status = 'sending'; // the worker started it as the cancel went out
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel schedule' }).click();
  const note = page.locator('#run-late');
  await expect(note).toHaveText("Sending started before your cancel reached us, so the schedule wasn't cancelled. You can stop sending once it's under way.");
  await expect(note).toBeFocused();
  await expect(heading(page)).toHaveText('Starting…');
  await shot(page, 'cancel-too-late');

  state.status = 'scheduled';
  await page.goto('/campaigns/7');
  state.answer = 'already_started';
  await page.getByRole('button', { name: 'Change time' }).click();
  state.status = 'sending';
  await page.getByRole('alertdialog').getByRole('button', { name: 'Save new time' }).click();
  await expect(page.locator('#run-late')).toHaveText("Sending started before your new time reached us, so it's sending now. You can stop sending once it's under way.");
  await expect(page.locator('#run-late')).toBeFocused();

  state.status = 'scheduled';
  await page.goto('/campaigns/7');
  state.answer = 'not_scheduled';
  await page.getByRole('button', { name: 'Cancel schedule' }).click();
  state.status = 'draft'; // another tab cancelled it
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel schedule' }).click();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
  await expect(page.locator('p[role="status"]').filter({ hasText: 'This schedule was already cancelled, so the campaign is a draft again.' })).toBeAttached();
  await expect(page.getByText("We couldn't cancel the schedule")).toHaveCount(0);
});

test('at the time the page says Starting by itself, loads the campaign every 5 s, then the run takes over (SA-60 §6)', async ({ page }) => {
  const state = await campaign(page, 'scheduled', T0 + 60_000);
  await expect(heading(page)).toHaveText('Scheduled for Thu 19 Nov 2026, 10:53 am SGT');
  const before = state.gets;
  await page.clock.runFor(30_000);
  expect(state.gets).toBe(before); // no polling before the time
  await page.clock.runFor(30_000);
  await expect(heading(page)).toHaveText('Starting…');
  await expect(page.getByRole('button', { name: 'Cancel schedule' })).toHaveCount(0);
  await page.clock.runFor(5_000);
  await expect.poll(() => state.gets).toBe(before + 1);
  await page.clock.runFor(5_000);
  await expect.poll(() => state.gets).toBe(before + 2);
  state.status = 'sending';
  await page.clock.runFor(5_000);
  await expect(page.getByText('Status: Starting')).toBeAttached(); // the run's postmark
  await expect(page.getByText('Sending begins in a few seconds. You can leave this page.')).toBeVisible();
});

test('a list campaign: the sheet names the list, and says who gets it only when a time is chosen (SA-65 item 4, D-156 second addendum)', async ({ page }) => {
  await campaign(page, 'draft', null, { list: true });
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Send this campaign?' });
  await expect(sheet.getByText('from the list Flu jab reminders')).toBeVisible();
  const line = sheet.getByText('Sends to whoever is on the list when sending starts.');
  await expect(sheet.getByRole('radio', { name: 'Now' })).toBeChecked();
  await expect(line).toHaveCount(0);
  await sheet.getByRole('radio', { name: 'At a time I choose' }).check();
  await expect(line).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Schedule for 4,782 recipients' })).toBeVisible();
  await shot(page, 'when-list');
  await sheet.getByRole('radio', { name: 'Now' }).check();
  await expect(line).toHaveCount(0);
});

test('a scheduled campaign whose review doesn’t load says no "from undefined" (as b3d9cb40)', async ({ page }) => {
  await campaign(page, 'scheduled', NINE_TOMORROW);
  await page.route('/api/campaigns/7/recipients/review', (r) => r.fulfill({ status: 500, json: { code: 'internal_server', message: '' } }));
  await page.reload();
  await expect(heading(page)).toHaveText('Scheduled for Fri 20 Nov 2026, 9:00 am SGT');
  const to = page.locator('section[aria-label="What you\'re sending"] dl').filter({ hasText: /^To/ });
  await expect(to).toBeVisible();
  await expect(to).not.toContainText('from');
  await expect(page.getByText('undefined')).toHaveCount(0);
});
