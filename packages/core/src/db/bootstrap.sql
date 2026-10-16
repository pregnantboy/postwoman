-- Postgres bootstrap (D-040). Run once per environment by the master user, before the first migrate:
-- in AWS by the human (Pulumi or runbook), locally from /docker-entrypoint-initdb.d, and by the
-- Testcontainers setup. Creates what migrator must not be able to: roles, their timeouts, and the
-- pg_partman extension. Idempotent. Passwords are not set here: locally see
-- docker/postgres/local-passwords.sql; in AWS grant rds_iam to each login role (infra.md §5).

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['migrator', 'api', 'worker', 'jobs', 'readonly'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN', r);
    END IF;
  END LOOP;
END $$;

-- On PG16+ a CREATEROLE creator (the RDS master is not a superuser) gets only ADMIN OPTION on the
-- roles it creates; AUTHORIZATION migrator and ALTER DEFAULT PRIVILEGES FOR ROLE migrator below need
-- membership.
GRANT migrator TO CURRENT_USER;

-- RDS IAM auth for every login role (the rds_iam role exists only on RDS).
DO $$
DECLARE r text;
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'rds_iam') THEN
    FOREACH r IN ARRAY ARRAY['migrator', 'api', 'worker', 'jobs', 'readonly'] LOOP
      EXECUTE format('GRANT rds_iam TO %I', r);
    END LOOP;
  END IF;
END $$;

-- Session timeouts by role, not by SET in app code (architecture.md §5.2). Values agreed with
-- infra-expert (infra.md §3): interactive roles fail fast; jobs runs chunked imports/exports.
ALTER ROLE api SET statement_timeout = '30s';
ALTER ROLE api SET lock_timeout = '10s';
ALTER ROLE api SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE api SET transaction_timeout = '60s';
ALTER ROLE worker SET statement_timeout = '30s';
ALTER ROLE worker SET lock_timeout = '10s';
ALTER ROLE worker SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE worker SET transaction_timeout = '60s';
ALTER ROLE jobs SET statement_timeout = '5min';
ALTER ROLE jobs SET lock_timeout = '10s';
ALTER ROLE jobs SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE jobs SET transaction_timeout = '10min';
ALTER ROLE readonly SET statement_timeout = '5min';
ALTER ROLE readonly SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE readonly SET transaction_timeout = '10min';
ALTER ROLE readonly SET default_transaction_read_only = on;
ALTER ROLE migrator SET lock_timeout = '10s';
ALTER ROLE migrator SET idle_in_transaction_session_timeout = '60s';

-- migrator owns the schema objects. CREATE on the database because drizzle's migrator runs
-- CREATE SCHEMA IF NOT EXISTS for its journal schema, which checks the privilege even if it exists.
GRANT USAGE, CREATE ON SCHEMA public TO migrator;
DO $$ BEGIN EXECUTE format('GRANT CREATE ON DATABASE %I TO migrator', current_database()); END $$;
CREATE SCHEMA IF NOT EXISTS ops AUTHORIZATION migrator;

-- pg_partman v5 in its own schema; migrator calls create_parent and owns the partitions.
CREATE SCHEMA IF NOT EXISTS partman;
CREATE EXTENSION IF NOT EXISTS pg_partman SCHEMA partman;
-- Grants as in pg_partman's README for a non-superuser maintainer role.
GRANT ALL ON SCHEMA partman TO migrator;
GRANT ALL ON ALL TABLES IN SCHEMA partman TO migrator;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA partman TO migrator;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA partman TO migrator;
DO $$ BEGIN EXECUTE format('GRANT TEMPORARY ON DATABASE %I TO migrator', current_database()); END $$;

-- App roles: DML on migrator's tables. Narrowing to each module's tables and insert-only
-- audit_log is S-004 (infra.md §4.3).
GRANT USAGE ON SCHEMA public TO api, worker, jobs, readonly;
GRANT USAGE ON SCHEMA ops TO jobs; -- for ops.run_partition_maintenance() only
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO api, worker, jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO api, worker, jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT ON TABLES TO readonly;
