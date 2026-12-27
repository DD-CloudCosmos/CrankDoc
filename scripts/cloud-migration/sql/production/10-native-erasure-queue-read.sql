-- Default-off operator queue candidate. Apply only to the independently
-- verified production primary, after 06–08. No login, role membership, status
-- mutation, identity access or account data access is created here.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-queue-approved'
 OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'
 OR to_regclass('public.account_erasure_requests') IS NULL OR to_regclass('public.account_erasure_progress') IS NULL
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','account_erasure_progress','app_users','garage_bikes','synced_diagnostic_jobs') AND c.relrowsecurity AND c.relforcerowsecurity)<>5
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_receipt_writer')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_worker')
 THEN RAISE EXCEPTION 'Missing independently approved production erasure queue prerequisites'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_queue_read') THEN RAISE EXCEPTION 'Queue role already exists; inspect migration state'; END IF;
END $guard$;
CREATE ROLE crankdoc_erasure_queue_read NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_queue_read;
GRANT SELECT(request_id,requested_at) ON public.account_erasure_requests TO crankdoc_erasure_queue_read;
GRANT SELECT(request_id,phase,updated_at) ON public.account_erasure_progress TO crankdoc_erasure_queue_read;
CREATE POLICY erasure_queue_metadata ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_queue_read USING (true);
CREATE POLICY erasure_queue_progress ON public.account_erasure_progress FOR SELECT TO crankdoc_erasure_queue_read USING (true);
DO $verify$
DECLARE r text := 'crankdoc_erasure_queue_read'; t text; v text;
BEGIN
 IF NOT has_column_privilege(r,'public.account_erasure_requests','request_id','SELECT')
 OR NOT has_column_privilege(r,'public.account_erasure_requests','requested_at','SELECT')
 OR NOT has_column_privilege(r,'public.account_erasure_progress','phase','SELECT')
 OR NOT has_column_privilege(r,'public.account_erasure_progress','updated_at','SELECT')
 OR has_column_privilege(r,'public.account_erasure_requests','identity_uid','SELECT')
 OR has_table_privilege(r,'public.account_erasure_requests','SELECT')
 OR has_table_privilege(r,'public.account_erasure_progress','SELECT')
 THEN RAISE EXCEPTION 'Queue metadata scope verification failed'; END IF;
 FOREACH v IN ARRAY ARRAY['receipt_generation','receipt_sha256','provider_absent','provider_created_at'] LOOP
  IF has_column_privilege(r,'public.account_erasure_progress',v,'SELECT') THEN RAISE EXCEPTION 'Queue evidence access forbidden'; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.account_erasure_requests','public.account_erasure_progress'] LOOP
  IF has_table_privilege(r,t,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,t,'INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Queue writer privilege forbidden'; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.app_users','public.garage_bikes','public.synced_diagnostic_jobs'] LOOP
  IF has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Queue private workspace privilege forbidden'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname<>r AND pg_has_role(r,oid,'MEMBER'))
 OR EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r::regrole)
 THEN RAISE EXCEPTION 'Unexpected queue role membership'; END IF;
END $verify$;
COMMIT;
