import { execSync } from 'node:child_process';
import type { CampaignRunStatus } from '@postwoman/contracts';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { ports } from '../ports.js';

// S-055's measure (SA-54 §3.4, D-147 (6)): no SES call for a run later than 5 s after Stop, p95. Real api, worker
// and fake SES; the recipients are written by SQL as a checked import, so each cycle needs no upload. Pass: 19 of 20
// cycles within 5 s and none past the 15 s request timeout, then one cycle with a slow SES (2 s a call).
const SINK = process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`;
const ROWS = 5_000;
const CYCLES = 20;

const sql = (text: string) => execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
const hook = (body: object) => fetch(`${SINK}/hooks/throttle`, { method: 'PUT', body: JSON.stringify(body) });

type Sent = { receivedAt: string; tags: { Name: string; Value: string }[] };
const sentFor = async (runId: number) =>
  ((await (await fetch(`${SINK}/messages`)).json()) as Sent[]).filter((m) => m.tags.some((t) => t.Name === 'run_id' && t.Value === String(runId)));

/** A ready campaign of ROWS recipients, sent through the real route (sendWithoutTest, D-106); returns its run. */
async function sending(page: Page, n: number) {
  const call = async (method: 'GET' | 'POST' | 'PUT', path: string, data?: unknown) => {
    const res = await page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
    expect(res.status(), `${method} ${path}`).toBeLessThan(300);
    return res.json() as Promise<Record<string, unknown>>;
  };
  const { id } = (await call('POST', '/api/campaigns', { name: `Stop ${n}`, kind: 'standard' })) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Stop test', bodyHtml: '<p>Hello</p>' });
  sql(`
    WITH i AS (INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count)
               VALUES (${id}, 'campaigns/${id}/${crypto.randomUUID()}.csv', 'stop.csv', 'ready', '{recipient}', ${ROWS}) RETURNING id)
    INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
    SELECT i.id, g, 'stop${n}-c${id}-' || g || '@example.com', '{}' FROM i, generate_series(2, ${ROWS + 1}) g;`);
  const { version } = (await call('GET', `/api/campaigns/${id}`)) as { version: number };
  const { runId } = (await call('POST', `/api/campaigns/${id}/send`, { version, sendWithoutTest: true })) as { runId: number };
  return { id, runId, call };
}

/** Stop once at least 200 are out; the latest SES call for the run minus the Stop's commit time, in ms. */
async function stopLatency(page: Page, n: number) {
  const { id, runId, call } = await sending(page, n);
  await expect.poll(async () => (await sentFor(runId)).length, { timeout: 60_000 }).toBeGreaterThanOrEqual(200);
  await call('POST', `/api/campaigns/${id}/stop`);
  let run: CampaignRunStatus | undefined;
  await expect
    .poll(async () => (run = (await call('GET', `/api/campaigns/${id}/run`)) as unknown as CampaignRunStatus).status, { timeout: 60_000 })
    .toBe('stopped');
  const last = Math.max(...(await sentFor(runId)).map((m) => Date.parse(m.receivedAt)));
  return { latency: last - Date.parse(run!.stoppedAt!), run: run! };
}

test('Stop holds every email not yet handed to SES within 5 s, p95 (S-055, SA-54 §3.4)', async ({ page }) => {
  test.setTimeout(15 * 60_000);
  await signIn(page);
  const latencies: number[] = [];
  for (let n = 0; n < CYCLES; n++) {
    const { latency, run } = await stopLatency(page, n);
    latencies.push(latency);
    expect(run.counts.unsent).toBeGreaterThan(0); // stopped mid-run, the rest held
    expect(run.notFinished).toBe(0);
    expect(run.canResume).toBe(true);
  }
  console.log(`stop latency ms: ${latencies.join(', ')}`);
  expect(latencies.filter((ms) => ms <= 5_000).length).toBeGreaterThanOrEqual(CYCLES - 1);
  expect(Math.max(...latencies)).toBeLessThanOrEqual(15_000);
  expect(((await (await fetch(`${SINK}/stats`)).json()) as { duplicateDeliveryIds: string[] }).duplicateDeliveryIds).toEqual([]);
});

test('with a slow SES (2 s a call), calls already in flight still started within 5 s of Stop', async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await signIn(page); // before the hook: the sign-in code goes through the fake SES too
  await hook({ latencyMs: 2_000 });
  try {
    const { latency } = await stopLatency(page, CYCLES);
    console.log(`stop latency with slow SES: ${latency} ms`);
    expect(latency).toBeLessThanOrEqual(5_000);
  } finally {
    await hook({});
  }
});
