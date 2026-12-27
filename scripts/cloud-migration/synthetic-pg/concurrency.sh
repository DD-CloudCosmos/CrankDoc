#!/usr/bin/env bash
# This script MUST run inside the disposable official PostgreSQL container,
# never against an existing host/server. It always starts a new Unix-socket-only
# cluster and has no access to actual account data or provider credentials.
set -euo pipefail
[[ ${CRANKDOC_SYNTHETIC_PG_QA:-} == 1 && $(id -u) == 0 ]] || { echo 'Disposable synthetic PostgreSQL container required'; exit 2; }
BASE=$(mktemp -d /tmp/crankdoc-synthetic-pg.XXXXXX)
chmod 0755 "$BASE"; mkdir "$BASE/data" "$BASE/socket"; chown postgres:postgres "$BASE/data" "$BASE/socket"; chmod 0700 "$BASE/data" "$BASE/socket"
cleanup(){ runuser -u postgres -- pg_ctl -D "$BASE/data" -m immediate stop >/dev/null 2>&1 || true; }
trap 'status=$?; if [[ $status != 0 ]]; then for f in "$BASE"/*.log "$BASE/data/server.log"; do [[ -f $f ]] && tail -20 "$f" >&2 || true; done; fi; cleanup; exit $status' EXIT
runuser -u postgres -- initdb -D "$BASE/data" --no-locale --encoding=UTF8 --auth-local=trust --auth-host=reject >/dev/null
runuser -u postgres -- pg_ctl -D "$BASE/data" -l "$BASE/data/server.log" -o "-k $BASE/socket -c listen_addresses=''" -w start >/dev/null
export PGHOST="$BASE/socket" PGPORT=5432 PGUSER=postgres PGDATABASE=crankdoc
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'CREATE DATABASE crankdoc' >/dev/null
SQL=scripts/cloud-migration/sql
{ echo "SET crankdoc.migration_target='gcp-staging';"; cat scripts/cloud-migration/synthetic-pg/fixture.sql "$SQL"/01-native-access.sql "$SQL"/02-native-workspace.sql "$SQL"/03-native-maintenance.sql "$SQL"/05-native-reference-operator.sql "$SQL"/06-native-erasure-foundation.sql "$SQL"/07-native-erasure-worker.sql "$SQL"/08-native-erasure-receipt-intake.sql; } | psql -X -v ON_ERROR_STOP=1 > "$BASE/setup.log"
psql -X -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE ROLE qa_workspace LOGIN NOINHERIT; GRANT crankdoc_workspace TO qa_workspace;
CREATE ROLE qa_request LOGIN NOINHERIT; GRANT crankdoc_erasure_request TO qa_request;
CREATE ROLE qa_status LOGIN NOINHERIT; GRANT crankdoc_erasure_status TO qa_status;
CREATE ROLE qa_restore LOGIN NOINHERIT; GRANT crankdoc_erasure_restore TO qa_restore;
CREATE ROLE qa_receipt LOGIN NOINHERIT; GRANT crankdoc_erasure_receipt_writer TO qa_receipt;
CREATE ROLE qa_worker LOGIN NOINHERIT; GRANT crankdoc_erasure_worker TO qa_worker;
SQL
PGUSER=qa_workspace psql -X -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
BEGIN; SET LOCAL ROLE crankdoc_workspace; SELECT set_config('crankdoc.identity_uid','synthetic-A',true);
INSERT INTO public.app_users(identity_uid) VALUES('synthetic-A');
INSERT INTO public.garage_bikes(id,owner_id,make,model,nickname) VALUES('00000000-0000-0000-0000-00000000000a',public.crankdoc_current_owner(),'QA','A','before'); COMMIT;
BEGIN; SET LOCAL ROLE crankdoc_workspace; SELECT set_config('crankdoc.identity_uid','synthetic-B',true);
INSERT INTO public.app_users(identity_uid) VALUES('synthetic-B');
INSERT INTO public.garage_bikes(id,owner_id,make,model,nickname) VALUES('00000000-0000-0000-0000-00000000000b',public.crankdoc_current_owner(),'QA','B','untouched'); COMMIT;
SQL
pg_dump -Fc -f "$BASE/pre-request.dump" crankdoc
wait_file(){ for _ in $(seq 1 200); do [[ -f $1 ]] && return; sleep .1; done; echo 'Expected fixture signal absent'; exit 1; }
wait_lock(){ for _ in $(seq 1 200); do [[ $(psql -XAt -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='$1' AND wait_event_type='Lock' AND wait_event='advisory'") == 1 ]] && return; sleep .1; done; echo 'Expected actual advisory lock wait absent'; exit 1; }
# Writer first waits for an already-authorized workspace save.
PGUSER=qa_workspace PGAPPNAME=qa-before psql -X -v ON_ERROR_STOP=1 > "$BASE/before.log" 2>&1 <<SQL &
BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL ROLE crankdoc_workspace; SET LOCAL statement_timeout='30s'; SELECT set_config('crankdoc.identity_uid','synthetic-A',true);
SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('synthetic-A',20261225::bigint));
UPDATE public.garage_bikes SET nickname='before-marker' WHERE id='00000000-0000-0000-0000-00000000000a';
\\! touch '$BASE/before-held'; while [ ! -f '$BASE/release-before' ]; do sleep .1; done
COMMIT;
SQL
A=$!; wait_file "$BASE/before-held"
PGUSER=qa_request PGAPPNAME=qa-marker psql -X -v ON_ERROR_STOP=1 > "$BASE/marker.log" 2>&1 <<SQL &
BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL ROLE crankdoc_erasure_request; SET LOCAL statement_timeout='30s'; SELECT set_config('crankdoc.identity_uid','synthetic-A',true);
INSERT INTO public.account_erasure_requests(identity_uid) VALUES('synthetic-A');
\\! touch '$BASE/marker-held'; while [ ! -f '$BASE/release-marker' ]; do sleep .1; done
COMMIT;
SQL
B=$!; wait_lock qa-marker; touch "$BASE/release-before"; wait "$A"; wait_file "$BASE/marker-held"
# Stale workspace transaction starts before the marker commits, waits, then
# must see the newly committed suppression in READ COMMITTED after obtaining lock.
PGUSER=qa_workspace PGAPPNAME=qa-stale psql -X -v ON_ERROR_STOP=1 > "$BASE/stale.log" 2>&1 <<'SQL' &
BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL ROLE crankdoc_workspace; SET LOCAL statement_timeout='30s'; SELECT set_config('crankdoc.identity_uid','synthetic-A',true);
SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('synthetic-A',20261225::bigint));
DO $$ DECLARE n bigint; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.account_erasure_requests WHERE identity_uid='synthetic-A') OR public.crankdoc_current_owner() IS NOT NULL OR EXISTS(SELECT 1 FROM public.app_users) OR EXISTS(SELECT 1 FROM public.garage_bikes) THEN RAISE EXCEPTION 'Stale session saw suppressed owner'; END IF;
 UPDATE public.garage_bikes SET nickname='forbidden' WHERE id='00000000-0000-0000-0000-00000000000a'; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Suppressed save succeeded'; END IF;
 BEGIN INSERT INTO public.app_users(identity_uid) VALUES('synthetic-A'); RAISE EXCEPTION 'Suppressed mapping recreated'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
COMMIT;
SQL
C=$!; wait_lock qa-stale; touch "$BASE/release-marker"; wait "$B"; wait "$C"
PGUSER=qa_workspace psql -X -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
BEGIN; SET LOCAL ROLE crankdoc_workspace; SELECT set_config('crankdoc.identity_uid','synthetic-B',true);
DO $$ BEGIN IF (SELECT count(*) FROM public.garage_bikes WHERE nickname='untouched')<>1 OR public.crankdoc_current_owner() IS NULL THEN RAISE EXCEPTION 'Unrelated owner changed'; END IF; END $$;
COMMIT;
SQL
# Preserve only a synthetic receipt tuple outside the DB, restore the actual
# pre-request dump into a second disposable database, replay permitted marker.
psql -X -v ON_ERROR_STOP=1 -At -c "SELECT request_id,requested_at FROM public.account_erasure_requests WHERE identity_uid='synthetic-A'" > "$BASE/receipt.txt"
IFS='|' read -r RID REQUESTED < "$BASE/receipt.txt"
createdb crankdoc_restore_qa; pg_restore -d crankdoc_restore_qa "$BASE/pre-request.dump" >/dev/null
PGUSER=qa_workspace psql -X -v ON_ERROR_STOP=1 -d crankdoc_restore_qa >/dev/null <<'SQL'
BEGIN; SET LOCAL ROLE crankdoc_workspace; SELECT set_config('crankdoc.identity_uid','synthetic-A',true); DO $$ BEGIN IF (SELECT count(*) FROM public.garage_bikes)<>1 THEN RAISE EXCEPTION 'Pre-request restore fixture missing'; END IF; END $$; COMMIT;
SQL
PGUSER=qa_restore psql -X -v ON_ERROR_STOP=1 -d crankdoc_restore_qa -v rid="$RID" -v requested="$REQUESTED" >/dev/null <<'SQL'
BEGIN; SET LOCAL ROLE crankdoc_erasure_restore; SELECT set_config('crankdoc.identity_uid','synthetic-A',true);
INSERT INTO public.account_erasure_requests(request_id,identity_uid,requested_at) VALUES(:'rid','synthetic-A',:'requested'); COMMIT;
SQL
PGUSER=qa_workspace psql -X -v ON_ERROR_STOP=1 -d crankdoc_restore_qa >/dev/null <<'SQL'
BEGIN; SET LOCAL ROLE crankdoc_workspace; SELECT set_config('crankdoc.identity_uid','synthetic-A',true); DO $$ BEGIN IF public.crankdoc_current_owner() IS NOT NULL OR EXISTS(SELECT 1 FROM public.garage_bikes) THEN RAISE EXCEPTION 'Restored suppressed owner visible'; END IF; END $$; COMMIT;
SQL
printf '%s\n' '{"syntheticOnly":true,"postgres17":true,"requestWaitedForWorkspace":true,"staleWorkspaceWaitedForMarker":true,"committedMarkerVisible":true,"suppressedReadWriteAndMappingDenied":true,"unrelatedOwnerUnchanged":true,"preRequestBackupRestored":true,"suppressionReplayDeniedRestoredOwner":true,"realProviderOrAccountData":false}'
