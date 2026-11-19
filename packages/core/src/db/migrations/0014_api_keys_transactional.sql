-- hand-written (SA-61 §6): no key exists yet; this keeps SET NOT NULL safe. Keep if regenerating.
UPDATE "api_keys" SET "valid_until" = "created_at" + interval '6 months' WHERE "valid_until" IS NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ALTER COLUMN "valid_until" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transactional_emails" ADD COLUMN "api_key_id" bigint;--> statement-breakpoint
ALTER TABLE "transactional_emails" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "transactional_emails" ADD COLUMN "request_hash" text;--> statement-breakpoint
ALTER TABLE "transactional_emails" ADD CONSTRAINT "transactional_emails_api_key_id_api_keys_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."api_keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_user_idx" ON "api_keys" USING btree ("user_id","created_at" DESC NULLS LAST) WHERE "api_keys"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "transactional_emails_idem_key" ON "transactional_emails" USING btree ("user_id","idempotency_key") WHERE "transactional_emails"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "transactional_emails_user_created_idx" ON "transactional_emails" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "transactional_emails_body_due_idx" ON "transactional_emails" USING btree ("created_at") WHERE "transactional_emails"."body_deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_label_check" CHECK (char_length("api_keys"."label") BETWEEN 1 AND 255);