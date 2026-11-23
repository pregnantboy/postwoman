-- No protected_messages row exists yet (nothing wrote the table before S-037), so ADD COLUMN ... NOT NULL needs no backfill (SA-66 §9).
ALTER TABLE "imports" DROP CONSTRAINT "imports_error_check";--> statement-breakpoint
ALTER TABLE "protected_messages" ADD COLUMN "import_id" bigint NOT NULL;--> statement-breakpoint
ALTER TABLE "protected_messages" ADD CONSTRAINT "protected_messages_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."imports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "protected_messages_import_idx" ON "protected_messages" USING btree ("import_id");--> statement-breakpoint
ALTER TABLE "protected_messages" DROP COLUMN "recipient";--> statement-breakpoint
ALTER TABLE "protected_messages" ADD CONSTRAINT "protected_messages_payload_check" CHECK ("protected_messages"."payload" LIKE 'v2.%');--> statement-breakpoint
ALTER TABLE "protected_messages" ADD CONSTRAINT "protected_messages_kdf_check" CHECK ("protected_messages"."kdf_params"->>'alg' = 'PBKDF2-SHA256' AND ("protected_messages"."kdf_params"->>'iterations')::int >= 600000);--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_error_check" CHECK ("imports"."error" IN ('no_recipient_column', 'no_rows', 'too_many_rows', 'file_too_large', 'missing_file', 'not_utf8', 'malformed_csv', 'list_changed', 'too_many_members', 'protected_format', 'internal'));