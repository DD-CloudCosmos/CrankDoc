-- Run only against an isolated NEW Cloud SQL restore, never the source.
-- Intended session must set crankdoc.migration_target to 'gcp-staging' or 'gcp-production-approved'.
BEGIN;
DO $$
BEGIN
  IF COALESCE(current_setting('crankdoc.migration_target',true),'') NOT IN ('gcp-staging','gcp-production-approved') THEN
    RAISE EXCEPTION 'Missing explicit new-target migration guard';
  END IF;
  IF to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL THEN
    RAISE EXCEPTION 'Supabase-managed schemas found: refusing to migrate source database';
  END IF;
END $$;

-- Existing restore must omit Supabase role grants and policies; fail if it did not.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN(
    'motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images',
    'recalls','glossary_terms','document_sources','document_chunks','extraction_jobs')) THEN
    RAISE EXCEPTION 'Restore includes source policies. Review filtered restore list before continuing.';
  END IF;
END $$;

-- Dedicated non-login, non-owner group roles; actual Cloud SQL runtime principals
-- are provisioned separately and granted only the required role membership.
CREATE ROLE crankdoc_catalogue NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE crankdoc_workspace NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE crankdoc_admin_read NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO crankdoc_catalogue, crankdoc_workspace, crankdoc_admin_read;

-- Close every table first. Public/reference access is explicitly granted only
-- to application server roles (no unauthenticated direct SQL endpoint).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC',t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
    IF t IN ('document_sources','document_chunks','extraction_jobs') THEN
      EXECUTE format('GRANT SELECT ON public.%I TO crankdoc_admin_read',t);
      EXECUTE format('CREATE POLICY gcp_private_admin_read ON public.%I FOR SELECT TO crankdoc_admin_read USING (true)',t);
    ELSE
      EXECUTE format('GRANT SELECT ON public.%I TO crankdoc_catalogue, crankdoc_workspace, crankdoc_admin_read',t);
      EXECUTE format('CREATE POLICY gcp_reference_read ON public.%I FOR SELECT TO crankdoc_catalogue, crankdoc_workspace, crankdoc_admin_read USING (true)',t);
    END IF;
  END LOOP;
END $$;

-- Revoke public RPC access by exact overload. The live source was verified as
-- SECURITY INVOKER. Refuse an unexpected privileged variant rather than grant it.
DO $$
DECLARE routine regprocedure;
BEGIN
  routine := to_regprocedure('public.match_document_chunks(vector,integer,uuid,text,text,text,double precision)');
  IF routine IS NULL THEN RAISE EXCEPTION 'Vector search routine missing'; END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid=routine::oid) THEN
    RAISE EXCEPTION 'Vector routine must be security invoker';
  END IF;
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',routine);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO crankdoc_admin_read',routine);
END $$;

-- Identity Platform UID is not a UUID. Keep an immutable internal owner UUID;
-- Firebase UID is derived from server-verified identity only, never email.
CREATE TABLE public.app_users (
  id uuid primary key default gen_random_uuid(),
  identity_uid text not null unique check (length(identity_uid) BETWEEN 1 AND 128),
  created_at timestamptz not null default now()
);
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_users FROM PUBLIC;
GRANT SELECT, INSERT(identity_uid) ON public.app_users TO crankdoc_workspace;
CREATE POLICY identity_own_read ON public.app_users FOR SELECT TO crankdoc_workspace
  USING (identity_uid = nullif(current_setting('crankdoc.identity_uid',true),''));
CREATE POLICY identity_own_create ON public.app_users FOR INSERT TO crankdoc_workspace
  WITH CHECK (identity_uid = nullif(current_setting('crankdoc.identity_uid',true),''));

-- SECURITY INVOKER: lookup is itself subject to RLS. A missing transaction-scoped
-- owner identity returns NULL, denying private rows.
CREATE FUNCTION public.crankdoc_current_owner() RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT id FROM public.app_users
  WHERE identity_uid = nullif(current_setting('crankdoc.identity_uid',true),'')
$$;
REVOKE ALL ON FUNCTION public.crankdoc_current_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crankdoc_current_owner() TO crankdoc_workspace;
COMMIT;
