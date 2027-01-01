#!/bin/sh
# Creates the database and its three roles. Runs once, as the superuser, from the postgres image's
# /docker-entrypoint-initdb.d hook (or by hand: POSTGRES_USER=postgres sh init-roles.sh).
#
#   pase_owner   owns the schema and runs Alembic migrations          (DATABASE_ADMIN_URL)
#   pase_app     the application at runtime; no superuser, no BYPASSRLS, so the row-level-security
#                policies from migration 0002 apply to every query     (DATABASE_URL)
#   pase_backup  pg_dump / pg_restore only. FORCE ROW LEVEL SECURITY makes pg_dump fail for any role
#                without BYPASSRLS, including the owner, instead of silently skipping rows.
#
# Passwords come from the environment; nothing is hard-coded.
set -eu
: "${PASE_OWNER_PASSWORD:?set PASE_OWNER_PASSWORD}"
: "${PASE_APP_PASSWORD:?set PASE_APP_PASSWORD}"
: "${PASE_BACKUP_PASSWORD:?set PASE_BACKUP_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres \
  -v owner_pw="$PASE_OWNER_PASSWORD" -v app_pw="$PASE_APP_PASSWORD" -v backup_pw="$PASE_BACKUP_PASSWORD" <<'SQL'
CREATE ROLE pase_owner  LOGIN PASSWORD :'owner_pw'  NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
CREATE ROLE pase_app    LOGIN PASSWORD :'app_pw'    NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
CREATE ROLE pase_backup LOGIN PASSWORD :'backup_pw' NOSUPERUSER NOCREATEROLE BYPASSRLS;
CREATE DATABASE pase OWNER pase_owner;
\connect pase
ALTER SCHEMA public OWNER TO pase_owner;
GRANT USAGE ON SCHEMA public TO pase_app;
ALTER DEFAULT PRIVILEGES FOR ROLE pase_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pase_app;
ALTER DEFAULT PRIVILEGES FOR ROLE pase_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO pase_app;
-- restore recreates objects owned by the schema owner
GRANT pase_owner TO pase_backup;
SQL
