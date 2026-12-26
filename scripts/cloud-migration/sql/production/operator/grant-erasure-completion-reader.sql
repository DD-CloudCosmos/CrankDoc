-- Optional operator-only step AFTER reviewed completion key/rate/role rollout.
-- Existing public workload only; read-only phase, no proof/identity mutation.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE login_name text := 'crankdoc-web@crankdoc-production-20261224.iam'; r text := 'crankdoc_erasure_completion_read';
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-completion-membership-approved'
 OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=login_name AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND NOT (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r::regrole)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('crankdoc_erasure_worker','crankdoc_erasure_receipt_writer','crankdoc_erasure_restore','crankdoc_erasure_queue_read','cloudsqlsuperuser','pg_read_all_data','pg_write_all_data','pg_execute_server_program') AND pg_has_role(login_name,oid,'MEMBER'))
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='account_erasure_progress' AND policyname='erasure_completion_exact')
 OR NOT has_column_privilege(r,'public.account_erasure_progress','phase','SELECT')
 OR has_column_privilege(r,'public.account_erasure_progress','provider_absent','SELECT')
 OR has_column_privilege(r,'public.account_erasure_requests','identity_uid','SELECT')
 OR has_column_privilege(login_name,'public.account_erasure_progress','phase','SELECT')
 THEN RAISE EXCEPTION 'Completion reader membership prerequisite failed'; END IF;
END $guard$;
GRANT crankdoc_erasure_completion_read TO "crankdoc-web@crankdoc-production-20261224.iam" WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;
DO $verify$
DECLARE login_name text := 'crankdoc-web@crankdoc-production-20261224.iam'; r text := 'crankdoc_erasure_completion_read';
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles a ON a.oid=m.roleid JOIN pg_roles b ON b.oid=m.member WHERE a.rolname=r AND b.rolname=login_name AND NOT m.inherit_option AND m.set_option AND NOT m.admin_option)
 OR (SELECT count(*) FROM pg_auth_members WHERE roleid=r::regrole)<>1
 OR has_column_privilege(login_name,'public.account_erasure_progress','phase','SELECT')
 THEN RAISE EXCEPTION 'Completion membership verification failed'; END IF;
END $verify$;
COMMIT;
