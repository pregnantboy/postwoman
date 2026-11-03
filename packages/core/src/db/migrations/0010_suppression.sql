ALTER TABLE "campaign_runs" ADD COLUMN "queued_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppressions" ADD COLUMN "reason_detail" text;--> statement-breakpoint
ALTER TABLE "suppressions" ADD CONSTRAINT "suppressions_reason_check" CHECK ("suppressions"."reason" IN ('none', 'never', 'inappropriate', 'spam', 'other'));--> statement-breakpoint
ALTER TABLE "suppressions" ADD CONSTRAINT "suppressions_reason_detail_check" CHECK (char_length("suppressions"."reason_detail") <= 500);--> statement-breakpoint
-- Existing runs have no skipped rows, so every materialised row was queued (SA-53 §9).
UPDATE "campaign_runs" SET "queued_count" = "recipient_count";