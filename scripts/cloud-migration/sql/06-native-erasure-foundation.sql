-- Chronological native-only foundation. No worker, deletion grants, public
-- role membership, or externally enabled requests. Apply only after 01-05.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR COALESCE(current_setting('crankdoc.migration_target',true),'') NOT IN ('gcp-staging','gcp-production-approved')
 OR to_regclass('public.app_users') IS NULL OR to_regclass('public.garage_bikes') IS NULL OR to_regclass('public.synced_diagnostic_jobs') IS NULL
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('app_users','garage_bikes','synced_diagnostic_jobs') AND NOT (c.relrowsecurity AND c.relforcerowsecurity))
 THEN RAISE EXCEPTION 'Missing native target guard'; END IF;
 IF to_regclass('public.account_erasure_requests') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_request')
 THEN RAISE EXCEPTION 'Erasure foundation already exists; inspect migration state'; END IF;
END $guard$;

-- Do not grant membership to a runtime login in this foundation. The eventual
-- intake and processing rollout requires separate approval and an independent
-- restore ledger. A request row suppresses this specific UID, not an email;
-- no FK to app_users: identity may not yet have a workspace, and the marker
-- must survive a later, separately implemented owner cascade.
CREATE ROLE crankdoc_erasure_request NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_request;
CREATE TABLE public.account_erasure_requests (
 request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 identity_uid text NOT NULL UNIQUE CHECK(length(identity_uid) BETWEEN 1 AND 128),
 requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_erasure_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_erasure_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_erasure_requests FROM PUBLIC,crankdoc_workspace,crankdoc_erasure_request;
DO $strip$
DECLARE role_name text;
BEGIN
 FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('crankdoc_catalogue','crankdoc_admin_read','crankdoc_maintenance','crankdoc_reference_operator') LOOP
  EXECUTE format('REVOKE ALL ON public.account_erasure_requests FROM %I',role_name);
 END LOOP;
END $strip$;

-- Workspace only needs to determine whether its own verified UID is suppressed.
GRANT SELECT(identity_uid) ON public.account_erasure_requests TO crankdoc_workspace;
GRANT SELECT,INSERT(identity_uid) ON public.account_erasure_requests TO crankdoc_erasure_request;
CREATE POLICY erasure_own_read ON public.account_erasure_requests FOR SELECT TO crankdoc_workspace,crankdoc_erasure_request
 USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
CREATE POLICY erasure_own_request ON public.account_erasure_requests FOR INSERT TO crankdoc_erasure_request
 WITH CHECK(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));

-- Use the same transaction-scoped UID lock as the application even if a future
-- approved request processor inserts directly. Trigger cannot change target.
CREATE FUNCTION public.crankdoc_lock_erasure_request() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.identity_uid IS DISTINCT FROM nullif(pg_catalog.current_setting('crankdoc.identity_uid',true),'') THEN
  RAISE EXCEPTION 'Invalid erasure identity' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.identity_uid,20261225::bigint));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.crankdoc_lock_erasure_request() FROM PUBLIC;
CREATE TRIGGER lock_erasure_request BEFORE INSERT ON public.account_erasure_requests
 FOR EACH ROW EXECUTE FUNCTION public.crankdoc_lock_erasure_request();

-- Replace the previous permissive policies rather than adding an OR branch.
-- crankdoc_current_owner() is an invoker reading app_users; the hidden owner
-- therefore cannot read, create or change garage/jobs even if a server caller
-- misses the explicit application gate. No existing records are erased here.
DROP POLICY identity_own_read ON public.app_users;
DROP POLICY identity_own_create ON public.app_users;
CREATE POLICY identity_own_read ON public.app_users FOR SELECT TO crankdoc_workspace
 USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),'') AND NOT EXISTS(
  SELECT 1 FROM public.account_erasure_requests r WHERE r.identity_uid=app_users.identity_uid));
CREATE POLICY identity_own_create ON public.app_users FOR INSERT TO crankdoc_workspace
 WITH CHECK(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),'') AND NOT EXISTS(
  SELECT 1 FROM public.account_erasure_requests r WHERE r.identity_uid=app_users.identity_uid));

DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) acl
   WHERE c.oid='public.account_erasure_requests'::regclass AND acl.grantee NOT IN
    (c.relowner,'crankdoc_workspace'::regrole::oid,'crankdoc_erasure_request'::regrole::oid))
 OR pg_has_role('crankdoc_workspace','crankdoc_erasure_request','MEMBER')
 OR has_column_privilege('crankdoc_workspace','public.account_erasure_requests','identity_uid','INSERT')
 OR has_column_privilege('crankdoc_workspace','public.account_erasure_requests','request_id','SELECT')
 OR NOT has_column_privilege('crankdoc_workspace','public.account_erasure_requests','identity_uid','SELECT')
 OR NOT has_column_privilege('crankdoc_erasure_request','public.account_erasure_requests','identity_uid','INSERT')
 OR has_table_privilege('crankdoc_erasure_request','public.account_erasure_requests','UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_request','public.app_users','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_request','public.garage_bikes','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_request','public.synced_diagnostic_jobs','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Unexpected erasure foundation grants'; END IF;
END $verify$;
COMMIT;
