#!/usr/bin/env bash
# Runs the SQL test suites against a throwaway local Postgres database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres bash supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-ch_test}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
$P -d "$DB" -f supabase/tests/_supabase_shim.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do $P -d "$DB" -f "$f" >/dev/null 2>&1 || { echo "migration failed: $f"; $P -d "$DB" -f "$f"; exit 1; }; done
echo "migrations OK"
$P -d "$DB" -f supabase/tests/contact_filter.test.sql 2>&1 | grep -E "NOTICE|ERROR|WARNING" || true
$P -d "$DB" -f supabase/tests/money.test.sql 2>&1 | grep -E "NOTICE|ERROR|FAIL|PASSED" || true
$P -d "$DB" -f supabase/tests/specialties.test.sql 2>&1 | grep -E "NOTICE|ERROR" || true
$P -d "$DB" -f supabase/tests/account_lockout.test.sql 2>&1 | grep -E "NOTICE|ERROR" || true
