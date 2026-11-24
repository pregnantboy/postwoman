-- unlock_user's grants (ADR 0006 §6a, S-151), for a user created after migration 0020 ran. Run as migrator_user, the
-- tables' owner, after creating the user (the human's step, as for server_user, D-050). Same as 0020's guarded block.
GRANT USAGE ON SCHEMA public TO unlock_user;
GRANT SELECT ON singpass_messages, campaigns TO unlock_user;
GRANT UPDATE (first_opened_at) ON singpass_messages TO unlock_user;
