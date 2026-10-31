DROP INDEX "campaign_runs_campaign_idx";--> statement-breakpoint
CREATE INDEX "campaign_runs_campaign_idx" ON "campaign_runs" USING btree ("campaign_id","id");