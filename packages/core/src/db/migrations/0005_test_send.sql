ALTER TABLE "campaigns" ADD COLUMN "last_test_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "last_test_to" text[];--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "last_test_row_no" integer;