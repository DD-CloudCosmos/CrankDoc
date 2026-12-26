-- Production-specific source candidate; apply only following separate approved release.
-- Staging sibling is immutable; only the initial target guard differs.
-- Staging verification candidate only; never grant a runtime login these roles
-- until the durable intake/restore and real concurrency/IAM test gates pass.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR (COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-approved' OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes')
 OR to_regclass('public.account_erasure_requests') IS NULL OR to_regclass('public.app_users') IS NULL
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','app_users','garage_bikes','synced_diagnostic_jobs') AND NOT(c.relrowsecurity AND c.relforcerowsecurity))
 THEN RAISE EXCEPTION 'Missing native erasure foundation guard'; END IF;
 IF to_regclass('public.account_erasure_progress') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('crankdoc_erasure_worker','crankdoc_erasure_restore')) THEN
 RAISE EXCEPTION 'Erasure worker roles already exist; inspect migration state'; END IF;
END $guard$;
CREATE ROLE crankdoc_erasure_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE crankdoc_erasure_restore NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_worker,crankdoc_erasure_restore;

-- Keep intake rows immutable. Progress lives in a separate worker-only table.
CREATE TABLE public.account_erasure_progress(
 request_id uuid PRIMARY KEY REFERENCES public.account_erasure_requests(request_id) ON DELETE RESTRICT,
 phase smallint NOT NULL DEFAULT 0 CHECK(phase BETWEEN 0 AND 5),
 receipt_generation text CHECK(receipt_generation ~ '^[0-9]{1,24}$'),
 receipt_sha256 text CHECK(receipt_sha256 ~ '^[a-f0-9]{64}$'),
 provider_absent boolean,
 provider_created_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((phase=0 AND receipt_generation IS NULL AND receipt_sha256 IS NULL) OR (phase>=1 AND receipt_generation IS NOT NULL AND receipt_sha256 IS NOT NULL)),
 CHECK((phase<2 AND provider_absent IS NULL AND provider_created_at IS NULL) OR (phase>=2 AND provider_absent IS NOT NULL AND ((provider_absent AND provider_created_at IS NULL) OR (NOT provider_absent AND provider_created_at IS NOT NULL))))
);
ALTER TABLE public.account_erasure_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_erasure_progress FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_erasure_progress FROM PUBLIC,crankdoc_workspace,crankdoc_erasure_request,crankdoc_erasure_worker,crankdoc_erasure_restore;
DO $strip$
DECLARE role_name text;
BEGIN
 FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('crankdoc_catalogue','crankdoc_admin_read','crankdoc_maintenance','crankdoc_reference_operator') LOOP
 EXECUTE format('REVOKE ALL ON public.account_erasure_progress FROM %I',role_name);
 END LOOP;
END $strip$;
GRANT SELECT,INSERT(request_id),UPDATE(phase,receipt_generation,receipt_sha256,provider_absent,provider_created_at) ON public.account_erasure_progress TO crankdoc_erasure_worker;
CREATE POLICY progress_worker ON public.account_erasure_progress FOR ALL TO crankdoc_erasure_worker
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''))
 WITH CHECK(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''));
GRANT SELECT ON public.account_erasure_requests TO crankdoc_erasure_worker;
CREATE POLICY erasure_worker_request ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_worker
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''));

-- The restore role may restore suppression markers from validated independent
-- ledger records, but cannot change a record, read private data or delete it.
GRANT SELECT,INSERT(request_id,identity_uid,requested_at) ON public.account_erasure_requests TO crankdoc_erasure_restore;
CREATE POLICY erasure_restore_read ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_restore
 USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
CREATE POLICY erasure_restore_insert ON public.account_erasure_requests FOR INSERT TO crankdoc_erasure_restore
 WITH CHECK(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));

-- Worker can see only a queued owner UID, at or after provider block phase.
-- It may delete only that exact owner at phase 2; existing FKs cascade. No
-- direct privileges on bikes/jobs are granted. A committed phase 3 is guarded
-- by absence of the owner; future retries cannot delete some other owner's row.
GRANT SELECT(identity_uid),DELETE ON public.app_users TO crankdoc_erasure_worker;
CREATE POLICY erasure_worker_owner_read ON public.app_users FOR SELECT TO crankdoc_erasure_worker
 USING(EXISTS(SELECT 1 FROM public.account_erasure_requests q JOIN public.account_erasure_progress p USING(request_id)
  WHERE q.request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'') AND q.identity_uid=app_users.identity_uid AND p.phase>=2));
CREATE POLICY erasure_worker_owner_delete ON public.app_users FOR DELETE TO crankdoc_erasure_worker
 USING(EXISTS(SELECT 1 FROM public.account_erasure_requests q JOIN public.account_erasure_progress p USING(request_id)
  WHERE q.request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'') AND q.identity_uid=app_users.identity_uid AND p.phase=2));

CREATE FUNCTION public.crankdoc_validate_erasure_progress() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.request_id IS DISTINCT FROM OLD.request_id OR NEW.phase<>OLD.phase+1
 OR (OLD.phase>=1 AND (NEW.receipt_generation IS DISTINCT FROM OLD.receipt_generation OR NEW.receipt_sha256 IS DISTINCT FROM OLD.receipt_sha256))
 OR (OLD.phase>=2 AND (NEW.provider_absent IS DISTINCT FROM OLD.provider_absent OR NEW.provider_created_at IS DISTINCT FROM OLD.provider_created_at))
 THEN RAISE EXCEPTION 'Invalid erasure stage transition' USING ERRCODE='23514'; END IF;
 IF NEW.phase=2 AND NEW.provider_created_at>(SELECT q.requested_at FROM public.account_erasure_requests q WHERE q.request_id=NEW.request_id)
 THEN RAISE EXCEPTION 'Identity chronology mismatch' USING ERRCODE='23514'; END IF;
 IF NEW.phase=3 AND EXISTS(SELECT 1 FROM public.app_users u JOIN public.account_erasure_requests q ON q.identity_uid=u.identity_uid WHERE q.request_id=NEW.request_id)
 THEN RAISE EXCEPTION 'Workspace erasure incomplete' USING ERRCODE='23514'; END IF;
 NEW.updated_at=pg_catalog.clock_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.crankdoc_validate_erasure_progress() FROM PUBLIC;
CREATE TRIGGER validate_erasure_progress BEFORE UPDATE ON public.account_erasure_progress FOR EACH ROW EXECUTE FUNCTION public.crankdoc_validate_erasure_progress();

DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) acl WHERE c.oid='public.account_erasure_progress'::regclass AND acl.grantee NOT IN(c.relowner,'crankdoc_erasure_worker'::regrole::oid))
 OR has_column_privilege('crankdoc_erasure_worker','public.account_erasure_requests','identity_uid','INSERT')
 OR has_column_privilege('crankdoc_erasure_worker','public.app_users','identity_uid','INSERT,UPDATE')
 OR pg_has_role('crankdoc_workspace','crankdoc_erasure_worker','MEMBER') OR pg_has_role('crankdoc_workspace','crankdoc_erasure_restore','MEMBER')
 OR pg_has_role('crankdoc_erasure_request','crankdoc_erasure_worker','MEMBER')
 OR has_table_privilege('crankdoc_erasure_worker','public.garage_bikes','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_worker','public.synced_diagnostic_jobs','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_worker','public.account_erasure_requests','INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore','public.app_users','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore','public.garage_bikes','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore','public.synced_diagnostic_jobs','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore','public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_request','public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_workspace','public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Unexpected erasure worker grants'; END IF;
END $verify$;
COMMIT;
