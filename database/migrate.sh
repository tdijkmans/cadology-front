#!/usr/bin/env bash
set -euo pipefail

# libpq treats PGDATABASE as a literal database name. Pass the URI to psql explicitly.
case "${MIGRATION_DATABASE_URL:-}" in
  postgres://*|postgresql://*) ;;
  *) echo 'MIGRATION_DATABASE_URL must be a PostgreSQL connection URI' >&2; exit 1 ;;
esac
for file in database/migrations/*.sql; do
  psql --dbname="$MIGRATION_DATABASE_URL" -X -q -w -v ON_ERROR_STOP=1 --single-transaction -f "$file"
done
