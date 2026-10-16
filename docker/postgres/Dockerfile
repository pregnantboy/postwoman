# Local and test Postgres: same major and partition manager as RDS (infra.md §12 point 1).
# Built with pg_partman 5.5.0 (PGDG keeps only the latest 5.x); RDS PG17 ships 5.4.3 on 17.10+.
# The migration test asserts the major is 5.
FROM postgres:17.11-trixie
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-partman \
  && rm -rf /var/lib/apt/lists/*
