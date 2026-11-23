-- S-036, S-138 (SA-67 §9): files replaces common_attachments, which nothing ever wrote, so it is dropped and
-- created rather than renamed column by column. The guard stops it if a row ever turns up.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "common_attachments") THEN RAISE EXCEPTION 'common_attachments has rows; migrate them before 0016'; END IF;
END $$;--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" bigint NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" bigint NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"s3_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"campaign_id" bigint NOT NULL,
	"status_at" timestamp with time zone,
	CONSTRAINT "files_status_check" CHECK ("files"."status" IN ('pending', 'ready', 'infected', 'unsupported', 'scan_failed', 'wrong_type', 'abandoned', 'removed')),
	CONSTRAINT "files_kind_check" CHECK ("files"."kind" IN ('image', 'attachment')),
	CONSTRAINT "files_size_check" CHECK ("files"."size" BETWEEN 1 AND 52428800),
	CONSTRAINT "files_name_check" CHECK (char_length("files"."original_name") BETWEEN 1 AND 255)
);
--> statement-breakpoint
DROP TABLE "common_attachments" CASCADE;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "files_s3_key_key" ON "files" USING btree ("s3_key");--> statement-breakpoint
CREATE INDEX "files_pending_idx" ON "files" USING btree ("created_at") WHERE "files"."status" = 'pending';