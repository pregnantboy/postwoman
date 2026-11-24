-- S-149, ADR 0006 §9 (D-177, D-183): password-protected email is removed. Guard first (PM ruling, A8): a password
-- campaign's messages are under password keys, so renaming them to 'singpass' would make messages nobody can open. This
-- stops instead and changes nothing (the migration runs in one transaction); delete those rows, then run it again.
DO $$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM "campaigns" WHERE "kind" = 'protected';
  IF n > 0 THEN
    RAISE EXCEPTION '0018_drop_protected: % campaign(s) with kind = ''protected'' exist. Password-protected email was removed (D-177, ADR 0006 §9) and these rows are not converted. Delete them (and their imports and protected_messages), then migrate again.', n;
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "protected_messages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "protected_messages" CASCADE;--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_protected_import_check";--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_kind_check";--> statement-breakpoint
ALTER TABLE "imports" DROP CONSTRAINT "imports_error_check";--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_singpass_import_check" CHECK ("campaigns"."kind" <> 'singpass' OR "campaigns"."target_type" = 'import');--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_kind_check" CHECK ("campaigns"."kind" IN ('standard', 'singpass'));--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_error_check" CHECK ("imports"."error" IN ('no_recipient_column', 'no_rows', 'too_many_rows', 'file_too_large', 'missing_file', 'not_utf8', 'malformed_csv', 'list_changed', 'too_many_members', 'internal'));