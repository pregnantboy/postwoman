import { failedCount, type RunCounts, type RunState } from '@postwoman/contracts';
import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { campaigns, createDb, createWriterDb, runMigrations } from '../index.js';
import { sql } from 'drizzle-orm';
import { problemsSql, runHasProblems, runStatus } from './index.js';

// "Sent with problems" parity (D-117 (1), SA-40 P2): runHasProblems() on the status page and problemsSql
// in the list give the same answer on every edge case, against real Postgres.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['campaign_stats_shards', 'campaign_runs', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
});

const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** A campaign whose latest run has `status` and `recipients`, with `counts` spread over two shards. */
async function campaign(name: string, status: RunState | null, recipients = 0, counts: Partial<RunCounts> = {}) {
  const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, $2, $3) RETURNING id`, [owner, name, status ? 'sending' : 'draft']);
  if (!status) return Number(id);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [id, `campaigns/${id}/${name}.csv`]);
  await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status, recipient_count) VALUES ($1, 'initial', $2, $3, $4)`, [id, importId, status, recipients]);
  for (const shard of [0, 1]) {
    const cols = Object.keys(counts).map(snake);
    // Odd counts put the extra one on shard 0, so the sum over shards is what's tested.
    const vals = Object.values(counts).map((n) => (shard === 0 ? Math.ceil(n / 2) : Math.floor(n / 2)));
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard${cols.map((c) => `, ${c}`).join('')}) VALUES ($1, $2${vals.map((_, i) => `, $${i + 3}`).join('')})`, [id, shard, ...vals]);
  }
  return Number(id);
}

const CASES: [name: string, status: RunState | null, recipients: number, counts: Partial<RunCounts>, problems: boolean | null][] = [
  ['no run', null, 0, {}, null],
  ['not done', 'running', 100, { failed: 5, complained: 1 }, null],
  // FE-94: a stopped or halted run is not done, so no Sent-with-problems flag either way (the badge says Stopped or Halted).
  ['stopped', 'stopped', 100, { delivered: 40, failed: 5, complained: 1 }, null],
  ['halted', 'halted', 100, { delivered: 40, bounced: 11 }, null],
  ['clean', 'done', 100, { delivered: 100 }, false],
  ['bounced under 2%', 'done', 51, { delivered: 50, bounced: 1 }, false],
  ['bounced at 2%', 'done', 50, { delivered: 49, bounced: 1 }, true],
  ['one complaint', 'done', 1000, { delivered: 999, complained: 1 }, true],
  ['one unconfirmed', 'done', 1000, { delivered: 999, unconfirmed: 1 }, true],
  ['one failed', 'done', 1000, { delivered: 999, failed: 1 }, true],
  ['one rejected', 'done', 1000, { delivered: 999, rejected: 1 }, true],
  ['one invalid', 'done', 1000, { delivered: 999, invalid: 1 }, true],
  ['one unsent', 'done', 1000, { delivered: 999, unsent: 1 }, true],
  ['only skipped (D-124 (9))', 'done', 1000, { delivered: 990, skippedBlacklisted: 6, skippedUnsubscribed: 4 }, false],
  ['nobody left', 'done', 0, {}, false],
];

describe('Sent with problems: status page and list agree (D-117 (1))', () => {
  it('every edge case, and "Needs attention" lists exactly the ones with problems', async () => {
    const ids = new Map<number, (typeof CASES)[number]>();
    for (const c of CASES) ids.set(await campaign(c[0], c[1], c[2], c[3]), c);

    const list = await campaigns.listCampaigns(app.dbRead, owner, { sort: 'created_desc', page: 1, pageSize: 50 });
    for (const item of list.items) {
      const [name, , , , expected] = ids.get(item.id)!;
      const run = await runStatus(app.db, item.id);
      expect({ name, list: item.problems, page: run?.problems ?? null, rule: run && runHasProblems(run) }).toEqual({
        name,
        list: expected,
        page: expected,
        rule: run && expected,
      });
    }

    const attention = await campaigns.listCampaigns(app.dbRead, owner, { status: 'attention', sort: 'created_desc', page: 1, pageSize: 50 });
    expect(attention.items.map((i) => i.name).sort()).toEqual(CASES.filter((c) => c[4]).map((c) => c[0]).sort());
    expect(attention.total).toBe(attention.items.length);
  });
});

describe('runStatus: the state word and "not finished" (SA-54 §2, P-9)', () => {
  it('stopped reads Stopping until the stop job finishes it; halted stays halted; not finished never drops below 0', async () => {
    const stopped = await campaign('stopped', 'stopped', 10, { delivered: 4 });
    expect(await runStatus(app.db, stopped)).toMatchObject({ status: 'stopping', notFinished: 6, canResume: false });
    await q(`UPDATE campaign_runs SET finished_at = now() WHERE campaign_id = $1`, [stopped]);
    expect(await runStatus(app.db, stopped)).toMatchObject({ status: 'stopped', notFinished: 6, canResume: false }); // nothing unsent or failed to resume (SA-68 §6)
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, unsent) VALUES ($1, 15, 6)`, [stopped]); // as the stop job leaves it
    expect(await runStatus(app.db, stopped)).toMatchObject({ status: 'stopped', notFinished: 0, canResume: true });

    const halted = await campaign('halted', 'halted', 10, { delivered: 1, bounced: 11 });
    expect(await runStatus(app.db, halted)).toMatchObject({ status: 'halted', notFinished: 0, canResume: false });
    await q(`UPDATE campaign_runs SET finished_at = now() WHERE campaign_id = $1`, [halted]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, failed) VALUES ($1, 15, 1)`, [halted]);
    expect(await runStatus(app.db, halted)).toMatchObject({ status: 'halted', canResume: true });
  });
});

describe('latest-run lookup (SA-44 P1)', () => {
  it('probes campaign_runs_campaign_idx, never walks campaign_runs_pkey backwards', async () => {
    // Many officers' runs after this campaign's, so a backward pkey walk would be the cheap-looking plan.
    const target = await campaign('target', 'done', 10, { delivered: 10 });
    await q(`INSERT INTO campaigns (owner_user_id, name, status) SELECT $1, 'c' || g, 'sent' FROM generate_series(1, 2000) g`, [owner]);
    await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns)
      SELECT id, 'campaigns/' || id || '/f.csv', 'f.csv', 'ready', '{recipient}' FROM campaigns WHERE id <> $1`, [target]);
    await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status, recipient_count) SELECT campaign_id, 'initial', id, 'done', 10 FROM imports WHERE campaign_id <> $1`, [target]);
    await q('ANALYZE');
    const plan = (await app.db.execute(sql`EXPLAIN (COSTS OFF) SELECT ${problemsSql(target)}`)).rows.map((r) => Object.values(r)[0]).join('\n');
    expect(plan).toContain('campaign_runs_campaign_idx');
    expect(plan).not.toContain('campaign_runs_pkey');
  });
});

describe('failedCount (D-102 (7))', () => {
  it('folds failed, rejected, unsent, both skipped and invalid; nothing else', () => {
    const counts: RunCounts = { accepted: 1, delivered: 1, opened: 1, bounced: 1, complained: 1, rejected: 2, failed: 3, unsent: 4, skippedBlacklisted: 5, skippedUnsubscribed: 6, invalid: 7, unconfirmed: 1 };
    expect(failedCount(counts)).toBe(27);
  });
});
