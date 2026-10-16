-- Suppression policy defaults (ADR 0003 §4, D-022, D-033): list campaigns record and enforce at list
-- scope, one-off import campaigns at officer scope; the scopes don't cross. Changes only by migration.
INSERT INTO "suppression_policy" ("campaign_target_type", "records_scope", "enforced") VALUES
  ('list', 'list', true),
  ('import', 'officer', true);
