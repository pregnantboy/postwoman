// The Vercel demo's inbox (S-163, UX-75 docs/rewrite/ux/demo-screens.md §3): GET /api/demo/mail and /api/demo/mail/:id.

/** What "Campaign" shows: a campaign's name (a test send says so), or what the mail is. */
export type DemoMailSource = { campaign: string; test: boolean } | { other: 'officer_notice' | 'transactional' };
/** Its SES events' outcome, known at send in the demo (the simulator decides). */
export type DemoMailStatus = 'sent' | 'delivered' | 'bounced' | 'complained';

export interface DemoMailItem {
  id: string;
  sentAt: string;
  to: string;
  subject: string;
  source: DemoMailSource | null;
  status: DemoMailStatus;
}
export interface DemoMailPage {
  items: DemoMailItem[];
  /** More than the newest 200 are kept. */
  more: boolean;
}
export interface DemoMailDetail extends DemoMailItem {
  from: string;
  /** The message's List-Unsubscribe page, shown beside the sandboxed frame, which can't open links (FE-148). */
  unsubscribeUrl: string | null;
  /** False past a send's first 50 emails, whose HTML isn't kept. */
  hasHtml: boolean;
}
