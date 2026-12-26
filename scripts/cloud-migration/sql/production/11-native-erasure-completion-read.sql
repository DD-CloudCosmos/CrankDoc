-- Default-off completion status reader; independent from user identity,
-- receipt writer, worker, queue metadata and workspace. No login or membership.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-completion-approved'
 OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','account_erasure_progress','app_users','garage_bikes','synced_diagnostic_jobs') AND c.relrowsecurity AND c.relforcerowsecurity)<>5
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_receipt_writer')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_queue_read')
 THEN RAISE EXCEPTION 'Missing approved completion prerequisites'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_completion_read') THEN RAISE EXCEPTION 'Completion role already exists; inspect migration state'; END IF;
END $guard$;
CREATE ROLE crankdoc_erasure_completion_read NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_completion_read;
GRANT SELECT(request_id,phase) ON public.account_erasure_progress TO crankdoc_erasure_completion_read;
CREATE POLICY erasure_completion_exact ON public.account_erasure_progress FOR SELECT TO crankdoc_erasure_completion_read
 USING (request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''));
DO $verify$
DECLARE r text := 'crankdoc_erasure_completion_read'; t text; v text;
BEGIN
 IF NOT has_column_privilege(r,'public.account_erasure_progress','request_id','SELECT')
 OR NOT has_column_privilege(r,'public.account_erasure_progress','phase','SELECT')
 OR has_table_privilege(r,'public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_any_column_privilege(r,'public.account_erasure_progress','INSERT,UPDATE,REFERENCES')
 THEN RAISE EXCEPTION 'Completion metadata grant invalid'; END IF;
 FOREACH v IN ARRAY ARRAY['receipt_generation','receipt_sha256','provider_absent','provider_created_at','updated_at'] LOOP
  IF has_column_privilege(r,'public.account_erasure_progress',v,'SELECT') THEN RAISE EXCEPTION 'Completion evidence access forbidden'; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.account_erasure_requests','public.app_users','public.garage_bikes','public.synced_diagnostic_jobs'] LOOP
  IF has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Completion identity or workspace privilege forbidden'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r::regrole)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname<>r AND pg_has_role(r,oid,'MEMBER'))
 THEN RAISE EXCEPTION 'Unexpected completion role membership'; END IF;
END $verify$;
COMMIT;
