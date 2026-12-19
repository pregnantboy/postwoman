import { execSync } from 'node:child_process';
import type { CampaignRunStatus } from '@postwoman/contracts';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { ports } from '../ports.js';

// S-070 end to end: real send route, worker and fake SES. A campaign's email carries List-Unsubscribe and
// one-click (RFC 8058) and the footer link; a mail client's one-click POST unsubscribes; the footer link then
// shows "already"; the same officer's next campaign skips that address and still mails the other.
const SINK = process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`;

const sql = (text: string) => execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
type Sent = { to: string[]; html: string; headers: { Name: string; Value: string }[]; tags: { Name: string; Value: string }[] };
const sentFor = async (runId: number) =>
  ((await (await fetch(`${SINK}/messages`)).json()) as Sent[]).filter((m) => m.tags.some((t) => t.Name === 'run_id' && t.Value === String(runId)));

/** Sends a campaign to `rows` through the real route (recipients as a checked import, as stop.spec does); waits for it to finish. */
async function sendTo(page: Page, name: string, rows: string[]) {
  const call = async (method: 'GET' | 'POST' | 'PUT', path: string, data?: unknown) => {
    const res = await page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
    expect(res.status(), `${method} ${path}`).toBeLessThan(300);
    return res;
  };
  const { id } = (await (await call('POST', '/api/campaigns', { name, kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Unsubscribe test', bodyHtml: '<p>Hello</p>' });
  sql(`
    WITH i AS (INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count)
               VALUES (${id}, 'campaigns/${id}/${crypto.randomUUID()}.csv', 'unsub.csv', 'ready', '{recipient}', ${rows.length}) RETURNING id)
    INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
    SELECT i.id, r.n + 1, r.email, '{}' FROM i, unnest(ARRAY['${rows.join("','")}']) WITH ORDINALITY AS r(email, n);`);
  const { version } = (await (await call('GET', `/api/campaigns/${id}`)).json()) as { version: number };
  const { runId } = (await (await call('POST', `/api/campaigns/${id}/send`, { version, sendWithoutTest: true })).json()) as { runId: number };
  await expect.poll(async () => ((await (await call('GET', `/api/campaigns/${id}/run`)).json()) as CampaignRunStatus).status, { timeout: 60_000 }).toBe('done');
  return { id, runId, report: async () => (await (await call('GET', `/api/campaigns/${id}/report.csv`)).text()).split('\r\n') };
}

test('one-click unsubscribes, the footer link then says already, and the next campaign skips that address (S-070)', async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await signIn(page);
  const tag = Date.now().toString(36);
  const [leaver, stayer] = [`leaver+${tag}@example.com`, `stayer+${tag}@example.com`];

  // (1)-(2) The first campaign's email to the leaver: both headers, and the footer link to the same URL.
  const first = await sendTo(page, `Unsubscribe 1 ${tag}`, [leaver, stayer]);
  await expect.poll(async () => (await sentFor(first.runId)).map((m) => m.to[0]).sort(), { timeout: 30_000 }).toEqual([leaver, stayer].sort());
  const mail = (await sentFor(first.runId)).find((m) => m.to.includes(leaver))!;
  const header = (name: string) => mail.headers.find((h) => h.Name === name)?.Value;
  const link = /^<(.+)>$/.exec(header('List-Unsubscribe') ?? '')?.[1] ?? '';
  // APP_ORIGIN's scheme: http on the local stack; production requires https (config.ts production checks).
  expect(link).toMatch(/^https?:\/\/[^/]+\/unsubscribe\?t=[\w.-]+$/);
  expect(header('List-Unsubscribe-Post')).toBe('List-Unsubscribe=One-Click');
  expect(mail.html).toContain(`href="${link}"`);

  // (3) One-click as a mail client sends it (RFC 8058): a form POST to the header's URL, no cookie, no page.
  const oneClick = await fetch(link, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  expect(oneClick.status).toBe(200);

  // (4) The footer link now shows the already state, with nothing to press to unsubscribe again.
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'You’re already unsubscribed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unsubscribe', exact: true })).toHaveCount(0);

  // (5) The same officer's next campaign to both: the leaver is skipped, the stayer gets it.
  await page.goto('/campaigns');
  const second = await sendTo(page, `Unsubscribe 2 ${tag}`, [leaver, stayer]);
  expect((await sentFor(second.runId)).map((m) => m.to[0])).toEqual([stayer]);
  const lines = await second.report();
  expect(lines.find((l) => l.includes(leaver))).toMatch(/^2,leaver\+[\w]+@example\.com,Skipped: unsubscribed,/);
  expect(lines.find((l) => l.includes(stayer))).toMatch(/^3,stayer\+[\w]+@example\.com,(Sent|Delivered),/);
});
