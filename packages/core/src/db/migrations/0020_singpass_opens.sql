-- S-151, ADR 0006 §6a (D-188, D-190, D-191): the final opened count, kept for the campaign's life.
ALTER TABLE "campaigns" ADD COLUMN "singpass_opened_count" integer;--> statement-breakpoint
-- unlock_user (ADR 0006 §6a, infra Q-I22, D-050): the narrow login the unlock service uses. The human creates it, so the
-- grants apply only if it exists now; a user created later gets them from unlock-user-grants.sql. Reads the messages and
-- campaigns, writes only the first-open time (set once by the 0019 trigger), nothing else.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unlock_user') THEN
    GRANT USAGE ON SCHEMA public TO unlock_user;
    GRANT SELECT ON singpass_messages, campaigns TO unlock_user;
    GRANT UPDATE (first_opened_at) ON singpass_messages TO unlock_user;
  END IF;
END $$;
