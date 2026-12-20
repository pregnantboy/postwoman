import { sql } from 'drizzle-orm';
import type { DemoMailSource } from '@postwoman/contracts';
import type { DbWriter } from '../db/index.js';
import type { DemoMail } from './transport.js';

const tag = (m: DemoMail, name: string) => m.tags.find((t) => t.Name === name)?.Value;
const OFFICER_NOTICES = new Set(['completion', 'report_digest', 'api_key_expiry']);
const id = (v: string | undefined) => (v && /^\d{1,15}$/.test(v) ? Number(v) : null);

/** Each mail's source: `campaign` on test, completion and BCC copies, `run_id` on campaign mail, else its kind. */
export async function demoMailSources(db: DbWriter, mails: DemoMail[]): Promise<Map<DemoMail, DemoMailSource | null>> {
  const campaignIds = new Set<number>();
  const runIds = new Set<number>();
  for (const m of mails) {
    const c = id(tag(m, 'campaign'));
    const r = id(tag(m, 'run_id'));
    if (c) campaignIds.add(c);
    else if (r) runIds.add(r);
  }
  const byCampaign = new Map<number, string>();
  const byRun = new Map<number, string>();
  if (campaignIds.size || runIds.size) {
    // One array parameter each, as a Postgres array literal: drizzle spreads a JS array into a list of parameters.
    const array = (ids: Set<number>) => `{${[...ids].join(',')}}`;
    const rows = (
      await db.execute(sql`
        SELECT c.id AS campaign_id, NULL::bigint AS run_id, c.name FROM campaigns c WHERE c.id = ANY(${array(campaignIds)}::bigint[])
        UNION ALL
        SELECT NULL, r.id, c.name FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id WHERE r.id = ANY(${array(runIds)}::bigint[])`)
    ).rows as { campaign_id: string | null; run_id: string | null; name: string }[];
    for (const r of rows) {
      if (r.campaign_id) byCampaign.set(Number(r.campaign_id), r.name);
      else byRun.set(Number(r.run_id), r.name);
    }
  }
  const sourceOf = (m: DemoMail): DemoMailSource | null => {
    const kind = tag(m, 'kind');
    if (kind === 'transactional') return { other: 'transactional' };
    if (kind && OFFICER_NOTICES.has(kind)) return { other: 'officer_notice' };
    const name = byCampaign.get(id(tag(m, 'campaign')) ?? 0) ?? byRun.get(id(tag(m, 'run_id')) ?? 0);
    return name === undefined ? null : { campaign: name, test: kind === 'test' };
  };
  return new Map(mails.map((m) => [m, sourceOf(m)]));
}
