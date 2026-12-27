-- Production-specific source candidate; apply only following separate approved release.
-- Staging sibling is immutable; only the initial target guard differs.
-- Source-only isolated restore-clone candidate. Do not apply to a primary
-- database, grant runtime membership, or reopen traffic from this migration.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR (COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-production-restore-cleanup-approved' OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes')
 OR to_regclass('public.account_erasure_requests') IS NULL OR to_regclass('public.account_erasure_progress') IS NULL
 OR to_regclass('public.app_users') IS NULL OR to_regclass('public.garage_bikes') IS NULL OR to_regclass('public.synced_diagnostic_jobs') IS NULL
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('account_erasure_requests','account_erasure_progress','app_users','garage_bikes','synced_diagnostic_jobs') AND NOT(c.relrowsecurity AND c.relforcerowsecurity))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_erasure_restore_cleanup')
 THEN RAISE EXCEPTION 'Missing isolated restore cleanup guard'; END IF;
 -- Known exact owner cascades only. Any new private table or altered schema
 -- requires a reviewed update instead of pretending cleanup covered it.
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.app_users'::regclass)<>2
 OR EXISTS(SELECT 1 FROM (VALUES ('public.garage_bikes'::regclass),('public.synced_diagnostic_jobs'::regclass)) expected(rel)
 WHERE NOT EXISTS(SELECT 1 FROM pg_constraint c
 WHERE c.contype='f' AND c.conrelid=expected.rel AND c.confrelid='public.app_users'::regclass
 AND c.confdeltype='c' AND c.convalidated
 AND c.conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=expected.rel AND attname='owner_id')]
 AND c.confkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid='public.app_users'::regclass AND attname='id')]
 AND NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgconstraint=c.oid AND t.tgenabled NOT IN ('O','A'))))
 THEN RAISE EXCEPTION 'Unexpected restored workspace cascade inventory'; END IF;
END $guard$;
CREATE ROLE crankdoc_erasure_restore_cleanup NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_erasure_restore_cleanup;
GRANT SELECT(request_id,identity_uid,requested_at) ON public.account_erasure_requests TO crankdoc_erasure_restore_cleanup;
CREATE POLICY erasure_cleanup_request ON public.account_erasure_requests FOR SELECT TO crankdoc_erasure_restore_cleanup
 USING(request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'')
 AND identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
GRANT SELECT(identity_uid),DELETE ON public.app_users TO crankdoc_erasure_restore_cleanup;
CREATE POLICY erasure_cleanup_owner_read ON public.app_users FOR SELECT TO crankdoc_erasure_restore_cleanup
 USING(EXISTS(SELECT 1 FROM public.account_erasure_requests q WHERE q.identity_uid=app_users.identity_uid
 AND q.request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'')
 AND q.identity_uid=nullif(current_setting('crankdoc.identity_uid',true),'')));
CREATE POLICY erasure_cleanup_owner_delete ON public.app_users FOR DELETE TO crankdoc_erasure_restore_cleanup
 USING(EXISTS(SELECT 1 FROM public.account_erasure_requests q WHERE q.identity_uid=app_users.identity_uid
 AND q.request_id::text=nullif(current_setting('crankdoc.erasure_request_id',true),'')
 AND q.identity_uid=nullif(current_setting('crankdoc.identity_uid',true),'')));
DO $verify$
BEGIN
 IF pg_has_role('crankdoc_workspace','crankdoc_erasure_restore_cleanup','MEMBER')
 OR pg_has_role('crankdoc_erasure_restore','crankdoc_erasure_restore_cleanup','MEMBER')
 OR pg_has_role('crankdoc_erasure_restore_cleanup','crankdoc_erasure_restore','MEMBER')
 OR pg_has_role('crankdoc_erasure_request','crankdoc_erasure_restore_cleanup','MEMBER')
 OR pg_has_role('crankdoc_erasure_worker','crankdoc_erasure_restore_cleanup','MEMBER')
 OR pg_has_role('crankdoc_erasure_receipt_writer','crankdoc_erasure_restore_cleanup','MEMBER')
 OR has_column_privilege('crankdoc_erasure_restore_cleanup','public.account_erasure_requests','identity_uid','INSERT,UPDATE')
 OR has_table_privilege('crankdoc_erasure_restore_cleanup','public.account_erasure_requests','INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore_cleanup','public.account_erasure_progress','SELECT,INSERT,UPDATE,DELETE')
 OR has_column_privilege('crankdoc_erasure_restore_cleanup','public.app_users','id','SELECT,INSERT,UPDATE')
 OR has_table_privilege('crankdoc_erasure_restore_cleanup','public.garage_bikes','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('crankdoc_erasure_restore_cleanup','public.synced_diagnostic_jobs','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Unexpected restore cleanup grants'; END IF;
END $verify$;
COMMIT;
