/** Error body for every API response, officer `/api` and public `/v1` alike. */
export interface ApiErrorBody {
  code: string;
  message: string;
  /** Officer `/api` validation errors only. */
  fields?: { path: string; message: string }[];
  /** Officer `/api` only (login, J13). */
  triesLeft?: number;
  retryAfterSeconds?: number;
  expiresAt?: number;
}

// Campaigns (S-020, S-021). Shapes shared by apps/api and apps/web.
export const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sending', 'stopped', 'halted', 'sent'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type CampaignKind = 'standard' | 'protected';
export const CAMPAIGN_NAME_MAX = 100; // D-065 (legacy allowed 255, campaign.routes.ts:31)
export const CAMPAIGN_PAGE_SIZE = 10; // legacy ITEMS_PER_PAGE, Campaigns.tsx:65
export const CAMPAIGN_SORTS = ['created_desc', 'created_asc', 'sent_desc', 'sent_asc'] as const;
export type CampaignSort = (typeof CAMPAIGN_SORTS)[number];
/** A status, or "attention" for halted + stopped (wireframe 04). */
export type CampaignStatusFilter = CampaignStatus | 'attention';

export interface CreateCampaignBody {
  name: string;
  kind: CampaignKind;
}
export interface CreatedCampaign {
  id: number;
  name: string;
  kind: CampaignKind;
  version: number;
}
export interface CampaignListItem {
  id: number;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  createdAt: string;
  sentAt: string | null;
  scheduledAt: string | null;
}
export interface CampaignListPage {
  items: CampaignListItem[];
  total: number;
  page: number;
  pageSize: number;
}
