-- Local and test only. In AWS both users already exist (D-046, D-050) and their passwords live in
-- the DB URL secrets (D-051). Password = user name. Runs before packages/core/src/db/pg-partman.sql.
CREATE USER migrator_user PASSWORD 'migrator_user';
CREATE USER server_user PASSWORD 'server_user';
