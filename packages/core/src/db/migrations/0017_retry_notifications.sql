ALTER TABLE "campaigns" ADD COLUMN "schedule_failed_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "include_unconfirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "bcc_copy_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "reminded_days" smallint;--> statement-breakpoint
-- Runs that ended before S-058 email nobody on deploy, and none gets a late BCC copy (SA-68 §9, M31). Hand-added.
UPDATE "campaign_runs" SET "notified_at" = now() WHERE "status" IN ('done', 'halted');--> statement-breakpoint
UPDATE "campaign_runs" SET "bcc_copy_sent_at" = now();--> statement-breakpoint
CREATE INDEX "campaign_runs_notify_idx" ON "campaign_runs" USING btree ("id") WHERE "campaign_runs"."notified_at" IS NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_reminded_days_check" CHECK ("api_keys"."reminded_days" IN (28, 14, 3, 1));