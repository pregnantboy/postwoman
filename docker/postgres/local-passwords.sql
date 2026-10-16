-- Local and test only: password = role name. AWS uses RDS IAM auth instead (infra.md §5).
ALTER ROLE migrator PASSWORD 'migrator';
ALTER ROLE api PASSWORD 'api';
ALTER ROLE worker PASSWORD 'worker';
ALTER ROLE jobs PASSWORD 'jobs';
ALTER ROLE readonly PASSWORD 'readonly';
