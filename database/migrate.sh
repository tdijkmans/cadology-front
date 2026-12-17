#!/usr/bin/env bash
set -euo pipefail

# libpq treats PGDATABASE as a literal database name. Pass the URI to psql explicitly.
case "${MIGRATION_DATABASE_URL:-}" in
  postgres://*|postgresql://*) ;;
  *) echo 'MIGRATION_DATABASE_URL must be a PostgreSQL connection URI' >&2; exit 1 ;;
esac
# Run the idempotent legacy bootstrap once, then remember each file in the
# same transaction as its DDL. Never recreate the old activity columns.
for file in database/migrations/*.sql; do
  psql --dbname="$MIGRATION_DATABASE_URL" -X -q -w -v ON_ERROR_STOP=1 --single-transaction \
    -v migration="$file" -f - <<'SQL'
SELECT pg_advisory_xact_lock(2822, 1);
CREATE SCHEMA IF NOT EXISTS cadology;
CREATE TABLE IF NOT EXISTS cadology.schema_migrations (
  filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
);
SELECT NOT EXISTS(SELECT FROM cadology.schema_migrations WHERE filename=:'migration') AS pending \gset
\if :pending
  \i :migration
  INSERT INTO cadology.schema_migrations(filename) VALUES (:'migration');
\endif
SQL
done
