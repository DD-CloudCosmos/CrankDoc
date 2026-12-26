-- Optional operator-only step AFTER reviewed worker infrastructure and exact
-- primary metadata verification. Never run as part of normal migration or on
-- a restore clone. NOLOGIN worker role already created by 07/08.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE login_name text := 'crankdoc-erasure-worker@crankdoc-production-20261224.iam';
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-worker-membership-approved'
 OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=login_name AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_worker' AND NOT (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','account_erasure_progress','app_users','garage_bikes','synced_diagnostic_jobs') AND c.relrowsecurity AND c.relforcerowsecurity) <> 5
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'crankdoc\_%' AND pg_has_role(login_name,oid,'MEMBER'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('cloudsqlsuperuser','pg_read_all_data','pg_write_all_data','pg_execute_server_program') AND pg_has_role(login_name,oid,'MEMBER'))
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='app_users' AND policyname='erasure_worker_owner_delete')
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='account_erasure_progress' AND policyname='receipt_progress_record')
 THEN RAISE EXCEPTION 'Worker membership prerequisite failed'; END IF;
END $guard$;
GRANT crankdoc_erasure_worker TO "crankdoc-erasure-worker@crankdoc-production-20261224.iam" WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;
DO $verify$
DECLARE login_name text := 'crankdoc-erasure-worker@crankdoc-production-20261224.iam'; t text; v text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles a ON a.oid=m.roleid JOIN pg_roles b ON b.oid=m.member WHERE a.rolname='crankdoc_erasure_worker' AND b.rolname=login_name AND NOT m.inherit_option AND m.set_option AND NOT m.admin_option)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'crankdoc\_%' AND rolname<>'crankdoc_erasure_worker' AND pg_has_role(login_name,oid,'MEMBER'))
 OR NOT has_column_privilege('crankdoc_erasure_worker','public.app_users','identity_uid','SELECT')
 OR NOT has_table_privilege('crankdoc_erasure_worker','public.app_users','DELETE')
 OR has_table_privilege('crankdoc_erasure_worker','public.app_users','SELECT,INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_any_column_privilege('crankdoc_erasure_worker','public.app_users','INSERT,UPDATE,REFERENCES')
 OR has_table_privilege('crankdoc_erasure_worker','public.account_erasure_requests','INSERT,UPDATE,DELETE')
 OR has_any_column_privilege('crankdoc_erasure_worker','public.account_erasure_requests','INSERT,UPDATE')
 OR has_any_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress','INSERT')
 OR NOT has_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress','phase','UPDATE')
 THEN RAISE EXCEPTION 'Worker membership verification failed'; END IF;
 FOREACH v IN ARRAY ARRAY['receipt_generation','receipt_sha256','request_id'] LOOP
  IF has_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress',v,'UPDATE') THEN RAISE EXCEPTION 'Worker cannot change immutable receipt evidence'; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.account_erasure_requests','public.account_erasure_progress','public.app_users','public.garage_bikes','public.synced_diagnostic_jobs'] LOOP
  IF has_table_privilege(login_name,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(login_name,t,'SELECT,INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Direct login private-data privilege forbidden'; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.garage_bikes','public.synced_diagnostic_jobs'] LOOP
  IF has_table_privilege('crankdoc_erasure_worker',t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('crankdoc_erasure_worker',t,'SELECT,INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Worker direct owner content privilege forbidden'; END IF;
 END LOOP;
END $verify$;
COMMIT;
