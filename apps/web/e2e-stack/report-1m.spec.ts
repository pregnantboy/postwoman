import { execFile, execSync } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { signIn } from './signin.js';

// S-062's 1M-row check (FE-96, SA-58 K20): the report streams a 1M-row campaign through the real api in keyset
// pages, in row order, without holding the file in memory. Rows are written by SQL as a finished run. Run on purpose:
// REPORT_1M=1 pnpm --filter @postwoman/web exec playwright test -c playwright.stack.config.ts e2e-stack/report-1m.spec.ts --workers=1
test.skip(!process.env.REPORT_1M, '1M-row report only on request');
const ROWS = 1_000_000;

const sql = (text: string) => execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
// The api's node process RSS in bytes, sampled while the file streams. Matched by its command line, not
// just `node`: the compose healthcheck runs a short-lived `node -e fetch(...)` in the same container.
const RSS = 'for p in /proc/[0-9]*; do [ "$(tr "\\0" " " < $p/cmdline 2>/dev/null)" = "node apps/api/dist/main.js " ] && sed -n "s/VmRSS:[^0-9]*\\([0-9]*\\).*/\\1/p" $p/status; done; true';
const apiMemory = async () => 1024 * Number((await promisify(execFile)('docker', ['compose', 'exec', '-T', 'api', 'sh', '-c', RSS], { cwd: '../..' })).stdout);

test('a 1M-row report streams every row once, in order, in bounded api memory (S-062)', async ({ page, baseURL }) => {
  test.setTimeout(10 * 60_000);
  await signIn(page);
  const res = await page.request.post('/api/campaigns', { data: { name: 'Report 1M', kind: 'standard' }, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await res.json()) as { id: number };
  // Every tenth row bounced hard, every hundredth skipped, and 1,000 unsubscribed from this campaign.
  sql(`
    WITH i AS (INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count)
               VALUES (${id}, 'campaigns/${id}/${crypto.randomUUID()}.csv', 'big.csv', 'ready', '{recipient}', ${ROWS}) RETURNING id),
    r AS (INSERT INTO campaign_runs (campaign_id, kind, import_id, status, materialised_at, finished_at, recipient_count)
          SELECT ${id}, 'initial', i.id, 'done', now(), now(), ${ROWS} FROM i RETURNING id, created_at)
    INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, error_code, error_detail, queued_at, status_at)
    SELECT ${id}, r.id, r.id, CASE WHEN g % 100 = 0 THEN -1 ELSE g / 50 END, g, 'r' || g || '@example.com',
      CASE WHEN g % 100 = 0 THEN 'skipped_blacklisted' WHEN g % 10 = 0 THEN 'bounced' ELSE 'delivered' END,
      CASE WHEN g % 100 <> 0 AND g % 10 = 0 THEN 'hard_bounce' END, CASE WHEN g % 100 <> 0 AND g % 10 = 0 THEN 'Permanent/General' END,
      r.created_at, now()
    FROM r, generate_series(2, ${ROWS + 1}) g;
    UPDATE campaigns SET status = 'sent', sent_at = now() WHERE id = ${id};
    INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, reason, via)
    SELECT 'officer', owner_user_id, 'r' || g || '@example.com', ${id}, 'spam', 'link'
    FROM campaigns, generate_series(3, ${ROWS + 1}, 1000) g WHERE id = ${id};`);

  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const before = await apiMemory();
  let peak = before;
  let sampling = true;
  const sampler = (async () => {
    while (sampling) peak = Math.max(peak, await apiMemory());
  })();

  const t0 = Date.now();
  const body = (await fetch(`${baseURL}/api/campaigns/${id}/report.csv`, { headers: { cookie } })).body!;
  let bytes = 0;
  let lines = 0;
  let last = 1; // the header is row 1
  let rest = '';
  let unsubscribed = 0;
  let outOfOrder = 0;
  let firstByte = 0;
  const decoder = new TextDecoder();
  for await (const chunk of body) {
    firstByte ||= Date.now() - t0;
    bytes += chunk.length;
    const parts = (rest + decoder.decode(chunk, { stream: true })).split('\r\n');
    rest = parts.pop()!;
    for (const line of parts) {
      if (lines++ === 0) {
        expect(line).toBe('Row,Recipient,Status,Reason,Time (SGT),Unsubscribed,Unsubscribe reason');
        continue;
      }
      const row = Number(line.slice(0, line.indexOf(',')));
      if (row !== last + 1) outOfOrder++;
      last = row;
      if (line.includes(',yes,')) unsubscribed++;
    }
  }
  const seconds = (Date.now() - t0) / 1000;
  sampling = false;
  await sampler;

  const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
  console.log(`report 1M: ${lines - 1} rows, ${mb(bytes)} MB in ${seconds} s, first byte after ${firstByte} ms; api RSS ${mb(before)} MB before, peak ${mb(peak)} MB`);
  expect(rest).toBe('');
  expect(lines - 1).toBe(ROWS);
  expect(outOfOrder, 'rows once, in spreadsheet order').toBe(0);
  expect(last).toBe(ROWS + 1);
  expect(unsubscribed).toBe(1_000);
  // Streamed, not built: the first page arrives at once, and the api grows by less than the file it sent
  // (the file held as a JS string would be twice its bytes).
  expect(firstByte).toBeLessThan(5_000);
  expect(peak - before).toBeLessThan(bytes);
});
