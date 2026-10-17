-- Postwoman pg_partman setup (infra.md §9, D-050/D-051). Run as the master user
-- (rds_superuser), connected to the Postwoman database. Idempotent.
-- In AWS the human runs this once per environment before the first migrate; locally it runs from
-- /docker-entrypoint-initdb.d and in the Testcontainers setup, after docker/postgres/local-users.sql.
CREATE SCHEMA IF NOT EXISTS partman;
CREATE EXTENSION IF NOT EXISTS pg_partman SCHEMA partman;  -- 5.x on Aurora PG 17.10+

-- migrator_user calls create_parent, owns the partitions, and runs maintenance through
-- ops.run_partition_maintenance() (pg_partman README grants for a non-superuser).
GRANT ALL ON SCHEMA partman TO migrator_user;
GRANT ALL ON ALL TABLES IN SCHEMA partman TO migrator_user;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA partman TO migrator_user;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA partman TO migrator_user;

-- Drizzle's migrator runs CREATE SCHEMA IF NOT EXISTS for its journal (schema ops), which
-- checks CREATE on the database; pg_partman needs TEMPORARY. Skip if migrator_user owns the DB.
DO $$ BEGIN
  EXECUTE format('GRANT CREATE, TEMPORARY ON DATABASE %I TO migrator_user', current_database());
END $$;
-- On PG15+ only the database owner can create in schema public by default.
GRANT USAGE, CREATE ON SCHEMA public TO migrator_user;
