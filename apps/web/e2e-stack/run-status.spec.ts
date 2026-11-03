import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// FE-56: the read-only status page after Send (UX-32, 9a-9f) and the list chips, against the stack.
// The run's progress is written straight into Postgres, as materialise, the send processor and the
// event ingest would, so this needs no send pipeline.
const dir = 'ux-review';
mkdirSync(dir, { recursive: true });

const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();

/** A draft with a message and a checked 3-row file, sent: campaign `sending`, run `materialising`. */
async function sentCampaign(page: Page, name: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name, kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Your flu jab, {{name}}', bodyHtml: '<p>Dear {{name}}</p>' });
  const runId = sql(`
    WITH i AS (INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count)
               VALUES (${id}, 'campaigns/${id}/${crypto.randomUUID()}.csv', 'flu-oct.csv', 'ready', '{recipient,name}', 3) RETURNING id),
         r AS (INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
               SELECT i.id, g, 'p' || g || '@example.com', jsonb_build_object('name', 'P' || g) FROM i, generate_series(2, 4) g),
         bad AS (INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason)
               SELECT i.id, 5, 'not-an-email', '{"name":"Bad"}', 'invalid', 'invalid_email' FROM i),
         c AS (UPDATE campaigns SET status = 'sending', sent_at = now(), last_test_sent_at = now(), last_test_sent_hash = 'older', last_test_to = '{officer@open.gov.sg}', last_test_row_no = 2 WHERE id = ${id})
    INSERT INTO campaign_runs (campaign_id, kind, status, import_id) SELECT ${id}, 'initial', 'materialising', i.id FROM i RETURNING id;`);
  return { id, runId: Number(runId) };
}

const banner = (page: Page) => page.getByRole('heading', { level: 2, name: /Starting|Sending|Sent|Nobody/ });
const live = (page: Page) => page.locator('p[role="status"]').first();

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('iframe[title="Email preview"]') // axe can't run inside the preview's script-less sandbox (draft.spec.ts)
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function shot(page: Page, name: string) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => window.scrollTo(0, 0)); // the first screen: the postmarked envelope (UX-49)
  await page.screenshot({ path: `${dir}/fe56-${name}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  // The preview is its own document: wait until it has drawn before the shot (UX-36 M2).
  await expect(page.frameLocator('iframe[title="Email preview"]').locator('td.pw-body')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320); // settles a frame after the resize
  await page.screenshot({ path: `${dir}/fe56-${name}-320.png`, fullPage: true });
  // The preview scrolled into the viewport: Chromium's full-page capture can leave an out-of-view frame unpainted.
  await page.locator('iframe[title="Email preview"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/fe56-${name}-320-preview.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('Starting, then Sending with counts, then Sent with a bounce; the list follows (9a, 9b, 9e)', async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page);
  const { id, runId } = await sentCampaign(page, 'Flu jab reminder, Oct 2026');
  // An edit left unsaved in this tab from before the send: it must not show, restore or ask to be saved.
  const user = (await (await page.request.get('/api/auth/session')).json()) as { user: { id: number } };
  await page.evaluate(([key]) => sessionStorage.setItem(key!, JSON.stringify({ version: 1, edits: { subject: 'Stale local edit' } })), [`pw:draft:${user.user.id}:${id}`]);
  await page.goto(`/campaigns/${id}`);

  await expect(banner(page)).toHaveText('Starting…');
  await expect(page.getByText('Starting', { exact: true })).toBeVisible(); // the postmark
  await expect(page.getByRole('button', { name: /Rename|Send|Schedule/ })).toHaveCount(0); // read-only
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('from flu-oct.csv', { exact: true })).toBeVisible(); // the envelope's address block (UX-36 L2)
  await expect(page.getByText('1 left out when you reviewed it', { exact: true })).toBeVisible();
  // Last test (UX-36 L2), here from before the message's last change (D-106, UX-38).
  await expect(page.getByText(/^\d{1,2}:\d{2} [ap]m SGT, before the last change$/)).toBeVisible();
  await expect(page.getByText('Your flu jab, {{name}}')).toBeVisible(); // the sent subject
  await expect(page.getByText('Stale local edit')).toHaveCount(0);
  await axe(page);
  await shot(page, 'starting');

  sql(`UPDATE campaign_runs SET status = 'running', recipient_count = 3 WHERE id = ${runId};
       INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES (${id}, 3, 1);`);
  await expect(banner(page)).toHaveText('Sending: 1 of 3 done', { timeout: 10_000 });
  await expect(live(page)).toHaveText('Sending started.');
  // A poll in the same state announces nothing: the region's spoken node isn't replaced (UX-34).
  const spoken = await live(page).evaluateHandle((el) => el.firstElementChild);
  sql(`UPDATE campaign_stats_shards SET accepted = 1 WHERE campaign_id = ${id}`);
  await page.waitForTimeout(6_000); // past one 5 s poll
  expect(await spoken.evaluate((node) => node?.isConnected)).toBe(true);
  await expect(page.getByRole('row', { name: /Waiting to send .* 2$/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Total .*3$/ })).toBeVisible();
  // D-102 (8): the Failed row's words (SA-37 E3).
  await expect(page.getByRole('row', { name: /^Failed / })).toContainText("Postman couldn't send it, or the email service refused it. It didn't reach the recipient.");
  await expect(page.getByLabel('Sending progress')).toHaveAttribute('value', '1');
  await axe(page);
  await shot(page, 'sending');

  sql(`UPDATE campaign_runs SET status = 'done', finished_at = now() WHERE id = ${runId};
       UPDATE campaign_stats_shards SET accepted = 0, delivered = 1, opened = 1, bounced = 1 WHERE campaign_id = ${id};
       UPDATE campaigns SET status = 'sent' WHERE id = ${id};`);
  await expect(banner(page)).toHaveText('Sent to 2 of 3', { timeout: 10_000 });
  await expect(live(page)).toHaveText('Sending finished. Sent to 2 of 3.');
  await expect(page.getByText('1 bounced. What each means is below.')).toBeVisible();
  await expect(page.getByRole('row', { name: /Waiting to send/ })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /^Delivered .* 2$/ })).toBeVisible(); // opened counts as delivered
  await expect(page.getByRole('link', { name: 'Tell us how this went' })).toHaveAttribute('href', /^https:\/\/form\.gov\.sg\/.*=e2e-/);
  await axe(page);
  await shot(page, 'sent');

  // The page and the list read the same server flag, so they say the same (D-117 (1), D-124 (8)).
  await expect(page.getByText('Sent with problems', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  const row = page.getByRole('row', { name: /Flu jab reminder, Oct 2026/ }).first();
  // D-110 (3a): 1 bounce in 3 is over 2%, so the list's chip warns (SA-37 E10).
  await expect(row.getByRole('cell').first()).toHaveText('Sent with problems');
});

test('a clean run says Sent on the page and in the list (D-124 (8), SA-37 E10)', async ({ page }) => {
  await signIn(page);
  const { id, runId } = await sentCampaign(page, 'Clean run');
  sql(`UPDATE campaign_runs SET status = 'done', finished_at = now(), recipient_count = 3 WHERE id = ${runId};
       INSERT INTO campaign_stats_shards (campaign_id, shard, delivered) VALUES (${id}, 0, 3);
       UPDATE campaigns SET status = 'sent' WHERE id = ${id};`);
  await page.goto(`/campaigns/${id}`);
  await expect(banner(page)).toHaveText('Sent to 3 of 3');
  await expect(page.getByText('Sent', { exact: true })).toBeVisible();
  await expect(page.getByText('Sent with problems', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  await expect(page.getByRole('row', { name: /Clean run/ }).first().getByRole('cell').first()).toHaveText('Sent');
});

test('"What you sent" says so when the preview fails, and Try again loads it (D-009)', async ({ page }) => {
  await signIn(page);
  const { id } = await sentCampaign(page, 'Preview fails');
  await page.route(`**/api/campaigns/${id}/preview`, (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":""}' }));
  await page.goto(`/campaigns/${id}`);
  await expect(page.getByText("We couldn't load the preview.")).toBeVisible();
  await page.unroute(`**/api/campaigns/${id}/preview`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.frameLocator('iframe[title="Email preview"]').locator('td.pw-body')).toBeVisible();
  await expect(page.getByText("We couldn't load the preview.")).toHaveCount(0);
});

test('a run that ends with nobody left says so, with no table (9f)', async ({ page }) => {
  await signIn(page);
  const { id, runId } = await sentCampaign(page, 'Nobody left');
  sql(`UPDATE campaign_runs SET status = 'done', finished_at = now() WHERE id = ${runId}; UPDATE campaigns SET status = 'sent' WHERE id = ${id};`);
  await page.goto(`/campaigns/${id}`);
  await expect(banner(page)).toHaveText('Nobody was left to send to');
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Tell us how this went' })).toBeVisible();
  await axe(page);
  await shot(page, 'nobody-left');
});

test('a sending campaign shows "Started …" in the list, and its Message view leads back to the status', async ({ page }) => {
  await signIn(page);
  const { id } = await sentCampaign(page, 'Still sending');
  await page.goto('/campaigns');
  const row = page.getByRole('row', { name: /Still sending/ });
  await expect(row.getByText('Sending', { exact: true })).toBeVisible();
  await expect(row.getByText(/^Started /)).toBeVisible();
  await page.goto(`/campaigns/${id}/message`);
  await expect(page).toHaveURL(new RegExp(`/campaigns/${id}$`));
  await expect(banner(page)).toHaveText('Starting…');
});

test('a failed poll keeps the numbers and offers Refresh now (9c)', async ({ page }) => {
  await signIn(page);
  const { id, runId } = await sentCampaign(page, 'Refresh failed');
  sql(`UPDATE campaign_runs SET status = 'running', recipient_count = 3 WHERE id = ${runId};
       INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES (${id}, 1, 1);`);
  await page.goto(`/campaigns/${id}`);
  await expect(banner(page)).toHaveText('Sending: 1 of 3 done');
  await page.route('**/api/campaigns/*/run', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":""}' }));
  await expect(page.getByText(/^Couldn't refresh at .* Showing numbers from .* Retrying…/)).toBeVisible({ timeout: 10_000 });
  await expect(live(page)).toHaveText("Couldn't refresh. Retrying.");
  await expect(banner(page)).toHaveText('Sending: 1 of 3 done'); // the numbers stay
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe56-refresh-failed-1280x720.png` });
  await page.unroute('**/api/campaigns/*/run');
  await page.getByRole('button', { name: 'Refresh now' }).click();
  await expect(page.getByRole('term').filter({ hasText: 'Updated' })).toBeVisible();
});
