-- Optional operator-only step after 10 and actual primary/login/IAM verification.
-- No password, service-account impersonation, or project IAM grant is created.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $grant$
DECLARE login_name text := nullif(current_setting('crankdoc.queue_operator_login',true),''); r text := 'crankdoc_erasure_queue_read'; t text;
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-queue-membership-approved'
 OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'
 OR login_name IS NULL OR login_name !~ '^[^@[:space:]]+@[^@[:space:]]+$' OR login_name LIKE '%.iam' OR login_name LIKE '%.gserviceaccount.com'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=login_name AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND NOT (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Queue operator prerequisite failed'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'crankdoc\_%' AND pg_has_role(login_name,oid,'MEMBER'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('cloudsqlsuperuser','pg_read_all_data','pg_write_all_data','pg_execute_server_program') AND pg_has_role(login_name,oid,'MEMBER'))
 OR EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r::regrole)
 THEN RAISE EXCEPTION 'Queue operator membership already present or too broad'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='account_erasure_requests' AND policyname='erasure_queue_metadata')
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='account_erasure_progress' AND policyname='erasure_queue_progress')
 OR NOT has_column_privilege(r,'public.account_erasure_requests','request_id','SELECT')
 OR has_column_privilege(r,'public.account_erasure_requests','identity_uid','SELECT')
 OR has_column_privilege(r,'public.account_erasure_progress','provider_absent','SELECT')
 THEN RAISE EXCEPTION 'Queue read-only schema not verified'; END IF;
 FOREACH t IN ARRAY ARRAY['public.account_erasure_requests','public.account_erasure_progress','public.app_users','public.garage_bikes','public.synced_diagnostic_jobs'] LOOP
  IF has_table_privilege(login_name,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(login_name,t,'SELECT,INSERT,UPDATE,REFERENCES')
  THEN RAISE EXCEPTION 'Queue operator login has direct private-data privilege'; END IF;
 END LOOP;
 EXECUTE format('GRANT %I TO %I WITH INHERIT FALSE, SET TRUE, ADMIN FALSE',r,login_name);
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles a ON a.oid=m.roleid JOIN pg_roles b ON b.oid=m.member WHERE a.rolname=r AND b.rolname=login_name AND NOT m.inherit_option AND m.set_option AND NOT m.admin_option)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'crankdoc\_%' AND rolname<>r AND pg_has_role(login_name,oid,'MEMBER'))
 OR has_column_privilege(login_name,'public.account_erasure_requests','request_id','SELECT')
 OR has_column_privilege(login_name,'public.account_erasure_progress','phase','SELECT')
 THEN RAISE EXCEPTION 'Queue membership verification failed'; END IF;
END $grant$;
COMMIT;
