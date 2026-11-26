import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { CampaignRunStatus, RunCounts } from '@postwoman/contracts';
import { expect, test, type Page } from '@playwright/test';

// FE-140: retry failed emails after Sent (S-056; UX-72 status.html retry-confirm, retry-unconfirmed, retry-failed,
// unconf-only, retry-unconf-only; SA-68 §6) and Rename beside the title in every state (S-022, D-164 Q-A6), api
// mocked. Words, focus, axe, the request body, and shots at 1280 and 320 (SCREENSHOTS=1).

const T0 = new Date('2026-10-26T17:00:00+08:00').getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const zero: RunCounts = { accepted: 0, delivered: 0, opened: 0, bounced: 0, complained: 0, rejected: 0, failed: 0, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0, unconfirmed: 0 };
const PROBLEMS: RunCounts = { ...zero, delivered: 4770, accepted: 24, bounced: 12, complained: 1, failed: 3, unconfirmed: 2 };
const TOTAL = 4812;
const sent = (over: Partial<CampaignRunStatus> = {}): CampaignRunStatus => ({
  runId: 1, status: 'done', recipientCount: TOTAL, counts: PROBLEMS, problems: true, notFinished: 0, invalidAddresses: 0, startedAt: iso(T0 - 3_600_000), finishedAt: iso(T0 - 600_000), stoppedAt: null,
  canResume: false, canRetry: true, retryable: { failedOrUnsent: 3, unconfirmed: 2 }, halt: null, report: { until: '2026-11-25T09:00:00.000Z', deletedAt: null }, asOf: iso(T0), ...over,
});

async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function shot(page: Page, name: string) {
  await axe(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  if (process.env.SCREENSHOTS) {
    mkdirSync('ux-review', { recursive: true });
    await page.screenshot({ path: `ux-review/fe140-${name}-320.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `ux-review/fe140-${name}-1280.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** Campaign 7, sent with problems; resume answers `state.answer`, and its body is kept. */
async function page7(page: Page, run: CampaignRunStatus, status: 'sent' | 'stopped' = 'sent') {
  const state = { run, answer: 202 as number | 'abort', bodies: [] as unknown[], renames: [] as unknown[] };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install({ time: T0 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'School term letter', kind: 'standard', status, version: 4, updatedAt: iso(T0), scheduledAt: null, bccMe: false, filesOrigin: 'http://files.test',
        message: { fromName: 'Ministry of Education', subject: 'Term letter', previewText: null, bodyHtml: '<p>Dear parent,</p>', replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg',
        lastTest: { status: 'current', sentAt: iso(T0 - 7_200_000), to: [], rowNo: 2 },
      },
    }),
  );
  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: { target: { type: 'import' }, ready: { id: 1, filename: 'term.csv', status: 'ready' }, pending: null, fields: [] } }));
  await page.route('/api/campaigns/7/preview', (r) => r.fulfill({ json: { subject: 'Term letter', preheader: '', html: '', row: { rowNo: 2, recipient: 'parent@example.com' } } }));
  await page.route('/api/campaigns/7/preview.html?**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>Dear parent,</p>' }));
  await page.route('/api/campaigns/7/run', (r) => r.fulfill({ json: state.run }));
  await page.route('/api/campaigns/7/resume', (r) => {
    state.bodies.push(r.request().postDataJSON());
    const a = state.answer;
    if (a === 'abort') return r.abort('connectionreset');
    if (a !== 202) return r.fulfill({ status: a, json: { code: 'internal_server', message: '' } });
    state.run = sent({ runId: 2, status: 'running', finishedAt: null, problems: null, canRetry: false, retryable: { failedOrUnsent: 0, unconfirmed: 0 } });
    return r.fulfill({ status: 202, json: { runId: 2 } });
  });
  await page.route('/api/campaigns/7/name', (r) => {
    state.renames.push(r.request().postDataJSON());
    return r.fulfill({ json: { name: (r.request().postDataJSON() as { name: string }).name, version: 5, updatedAt: iso(T0) } });
  });
  await page.goto('/campaigns/7');
  await expect(page.locator('#run-h')).toBeVisible();
  return state;
}

test('Retry 3 failed emails: the sheet, opting in to unconfirmed, a failure, then the retry starts (retry-confirm, retry-unconfirmed, retry-failed)', async ({ page }) => {
  const state = await page7(page, sent());
  const retry = page.getByRole('button', { name: 'Retry 3 failed emails' });
  await expect(retry).toBeVisible();
  await shot(page, 'retry-button');
  await retry.click();
  const sheet = page.getByRole('alertdialog', { name: 'Retry failed emails?' });
  await expect(sheet.getByRole('button', { name: 'Go back' })).toBeFocused();
  await expect(sheet).toContainText('3 recipients');
  await expect(sheet).toContainText('Emails that failed');
  await expect(sheet).toContainText('Not sent againDelivered, bounced, reported as spam, and refused by the email service');
  await expect(sheet.getByRole('button', { name: 'Send to 3 recipients' })).toBeVisible();
  await shot(page, 'retry-confirm');

  const also = sheet.getByRole('checkbox', { name: 'Also retry 2 unconfirmed emails' });
  await expect(also).toHaveAccessibleDescription('They may have arrived, so these people could get it twice.');
  await also.check();
  await expect(sheet).toContainText('Emails that failed, and 2 unconfirmed');
  await expect(sheet.getByRole('button', { name: 'Send to 5 recipients' })).toBeVisible();
  await shot(page, 'retry-unconfirmed');

  state.answer = 500;
  await sheet.getByRole('button', { name: 'Send to 5 recipients' }).click();
  await expect(sheet.getByRole('alert')).toContainText("We couldn't start the retry. Nothing was sent.");
  await expect(sheet.getByRole('alert')).toBeFocused();
  await shot(page, 'retry-failed');
  state.answer = 202;
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet).toBeHidden();
  expect(state.bodies).toEqual([{ includeUnconfirmed: true }, { includeUnconfirmed: true }]);
  await expect(page.locator('#run-h')).toBeFocused();
  await expect(page.getByRole('button', { name: /^Retry/ })).toBeHidden();
});

test('Go back keeps focus on Retry; a plain retry leaves unconfirmed out', async ({ page }) => {
  const state = await page7(page, sent());
  const retry = page.getByRole('button', { name: 'Retry 3 failed emails' });
  await retry.click();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(retry).toBeFocused();
  await retry.click();
  await page.getByRole('button', { name: 'Send to 3 recipients' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  expect(state.bodies).toEqual([{ includeUnconfirmed: false }]);
});

test('Only unconfirmed left: the button and sheet say so, with the warning stated (unconf-only, retry-unconf-only)', async ({ page }) => {
  const state = await page7(page, sent({ counts: { ...PROBLEMS, failed: 0 }, retryable: { failedOrUnsent: 0, unconfirmed: 2 } }));
  await page.getByRole('button', { name: 'Retry 2 unconfirmed emails' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Retry unconfirmed emails?' });
  await expect(sheet).toContainText('Unconfirmed emails');
  await expect(sheet).toContainText('These emails may have arrived, so some people could get it twice.');
  await expect(sheet.getByRole('checkbox')).toHaveCount(0);
  await shot(page, 'retry-unconf-only');
  await sheet.getByRole('button', { name: 'Send to 2 recipients' }).click();
  await expect(sheet).toBeHidden();
  expect(state.bodies).toEqual([{ includeUnconfirmed: true }]);
});

test('Nothing to retry, or stopped (Resume is the button there): no Retry', async ({ page }) => {
  await page7(page, sent({ canRetry: false, problems: false, counts: { ...zero, delivered: TOTAL }, retryable: { failedOrUnsent: 0, unconfirmed: 0 } }));
  await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0);
  await page7(page, sent({ status: 'stopped', canResume: true, stoppedAt: iso(T0 - 600_000), counts: { ...PROBLEMS, unsent: 10 }, retryable: { failedOrUnsent: 13, unconfirmed: 2 } }), 'stopped');
  await expect(page.getByRole('button', { name: 'Resume sending' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0);
});

test('Rename beside the title on a sent campaign (S-022, D-164 Q-A6)', async ({ page }) => {
  const state = await page7(page, sent());
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('School term letter');
  await page.getByRole('button', { name: 'Rename campaign' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename campaign' });
  await dialog.getByLabel('Campaign name').fill('School term letter, Term 4');
  await shot(page, 'rename-sent');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('School term letter, Term 4');
  expect(state.renames).toEqual([{ version: 4, name: 'School term letter, Term 4' }]);
});
