-- Production-specific source candidate; apply only following separate approved release.
-- Staging sibling is immutable; only the initial target guard differs.
-- Staging only. No runtime membership or service activation. Separate status
-- role cannot write a request; separate private receipt writer cannot delete
-- owners, modify provider state, read content or advance beyond phase 1.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR (COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-erasure-approved' OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes')
 OR to_regclass('public.account_erasure_requests') IS NULL OR to_regclass('public.account_erasure_progress') IS NULL
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','account_erasure_progress','app_users','garage_bikes','synced_diagnostic_jobs') AND NOT(c.relrowsecurity AND c.relforcerowsecurity))
 THEN RAISE EXCEPTION 'Missing staging erasure worker guard'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('crankdoc_erasure_status','crankdoc_erasure_receipt_writer')) THEN RAISE EXCEPTION 'Receipt intake roles already exist'; END IF;
END $guard$;
CREATE ROLE crankdoc_erasure_status NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE crankdoc_erasure_receipt_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_status,crankdoc_erasure_receipt_writer;
GRANT SELECT(request_id,identity_uid) ON public.account_erasure_requests TO crankdoc_erasure_status;
CREATE POLICY erasure_status_own ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_status
 USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
GRANT SELECT ON public.account_erasure_requests TO crankdoc_erasure_receipt_writer;
CREATE POLICY erasure_receipt_exact ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_receipt_writer
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''));
GRANT SELECT(request_id,phase,receipt_generation,receipt_sha256),INSERT(request_id),UPDATE(phase,receipt_generation,receipt_sha256) ON public.account_erasure_progress TO crankdoc_erasure_receipt_writer;
-- After separating receipt confirmation the deletion worker cannot create or
-- edit receipt evidence, even if a future operator attempts phase0 directly.
REVOKE INSERT(request_id),UPDATE(receipt_generation,receipt_sha256) ON public.account_erasure_progress FROM crankdoc_erasure_worker;
CREATE POLICY receipt_progress_read ON public.account_erasure_progress FOR SELECT TO crankdoc_erasure_receipt_writer
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),''));
CREATE POLICY receipt_progress_insert ON public.account_erasure_progress FOR INSERT TO crankdoc_erasure_receipt_writer
 WITH CHECK(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'') AND phase=0);
CREATE POLICY receipt_progress_record ON public.account_erasure_progress FOR UPDATE TO crankdoc_erasure_receipt_writer
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'') AND phase=0)
 WITH CHECK(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'') AND phase=1);
DO $verify$
BEGIN
 IF pg_has_role('crankdoc_workspace','crankdoc_erasure_status','MEMBER') OR pg_has_role('crankdoc_workspace','crankdoc_erasure_receipt_writer','MEMBER')
 OR pg_has_role('crankdoc_erasure_status','crankdoc_erasure_request','MEMBER') OR pg_has_role('crankdoc_erasure_receipt_writer','crankdoc_erasure_worker','MEMBER')
 OR has_column_privilege('crankdoc_erasure_status','public.account_erasure_requests','identity_uid','INSERT,UPDATE')
 OR has_table_privilege('crankdoc_erasure_status','public.account_erasure_requests','DELETE')
 OR has_table_privilege('crankdoc_erasure_status','public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE')
 OR has_column_privilege('crankdoc_erasure_receipt_writer','public.account_erasure_requests','identity_uid','INSERT,UPDATE')
 OR has_table_privilege('crankdoc_erasure_receipt_writer','public.account_erasure_requests','DELETE')
 OR has_column_privilege('crankdoc_erasure_receipt_writer','public.account_erasure_progress','provider_absent','SELECT,INSERT,UPDATE')
 OR has_column_privilege('crankdoc_erasure_receipt_writer','public.account_erasure_progress','provider_created_at','SELECT,INSERT,UPDATE')
 OR has_table_privilege('crankdoc_erasure_receipt_writer','public.account_erasure_progress','DELETE')
 OR has_table_privilege('crankdoc_erasure_receipt_writer','public.app_users','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_receipt_writer','public.garage_bikes','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_receipt_writer','public.synced_diagnostic_jobs','SELECT,INSERT,UPDATE,DELETE')
 OR has_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress','request_id','INSERT')
 OR has_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress','receipt_generation','UPDATE')
 OR has_column_privilege('crankdoc_erasure_worker','public.account_erasure_progress','receipt_sha256','UPDATE')
 THEN RAISE EXCEPTION 'Unexpected receipt or status grants'; END IF;
END $verify$;
COMMIT;
