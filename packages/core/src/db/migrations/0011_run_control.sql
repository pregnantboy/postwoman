ALTER TABLE "campaigns" ADD COLUMN "redacted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "report_expiry_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "stopped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "halt_base_hard" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_runs" ADD COLUMN "halt_base_sent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_stats_shards" ADD COLUMN "hard_bounced" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "status_at" timestamp with time zone;