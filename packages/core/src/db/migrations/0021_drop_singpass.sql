-- Singpass-verified email (E14, ADR 0006) is removed. Guard first, as 0018: a Singpass campaign's private messages are
-- encrypted under keys the app no longer uses, and its emails link to pages that no longer exist, so dropping them silently
-- would lose data. This stops instead and changes nothing (the migration runs in one transaction). To go on, delete those
-- campaigns for good, in one transaction and in this order, then run it again (unsubscribes are kept):
--   DELETE FROM deliveries WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM campaign_stats_shards WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM singpass_messages WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM campaign_runs WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM imports WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM files WHERE campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   UPDATE suppressions SET source_campaign_id = NULL WHERE source_campaign_id IN (SELECT id FROM campaigns WHERE kind = 'singpass');
--   DELETE FROM campaigns WHERE kind = 'singpass';
DO $$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM "campaigns" WHERE "kind" = 'singpass';
  IF n > 0 THEN
    RAISE EXCEPTION '0021_drop_singpass: % campaign(s) with kind = ''singpass'' exist. Singpass-verified email was removed and these rows are not converted. Delete them with the statements at the top of this migration file, then migrate again.', n;
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "singpass_messages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "singpass_messages" CASCADE;--> statement-breakpoint
-- 0019's set-once trigger went with the table; its function doesn't.
DROP FUNCTION singpass_first_opened_once();--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_kind_check";--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_singpass_import_check";--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_singpass_retention_check";--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_singpass_retention_required_check";--> statement-breakpoint
ALTER TABLE "import_rows" DROP CONSTRAINT "import_rows_reason_check";--> statement-breakpoint
ALTER TABLE "imports" DROP CONSTRAINT "imports_error_check";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "kind";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "singpass_retention_days";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "singpass_opened_count";--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_reason_check" CHECK ((coalesce("import_rows"."problem", '') = 'invalid') = ("import_rows"."reason" IS NOT NULL) AND "import_rows"."reason" IN ('invalid_email', 'missing_recipient', 'field_count'));--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_error_check" CHECK ("imports"."error" IN ('no_recipient_column', 'no_rows', 'too_many_rows', 'file_too_large', 'missing_file', 'not_utf8', 'malformed_csv', 'list_changed', 'too_many_members', 'internal'));--> statement-breakpoint
-- unlock_user (0020) has no service any more: take back what it still holds. The human drops the login itself, if it was made.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unlock_user') THEN
    REVOKE ALL ON campaigns FROM unlock_user;
    REVOKE ALL ON SCHEMA public FROM unlock_user;
  END IF;
END $$;
