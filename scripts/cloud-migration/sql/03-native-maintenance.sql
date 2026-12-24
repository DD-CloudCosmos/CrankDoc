-- Isolated restored Cloud SQL only. Never apply this to the Supabase source.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR to_regclass('public.app_users') IS NULL OR COALESCE(current_setting('crankdoc.migration_target',true),'') NOT IN ('gcp-staging','gcp-production-approved')
 THEN RAISE EXCEPTION 'Missing native target guard'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_maintenance') THEN RAISE EXCEPTION 'Maintenance role already exists; inspect migration state'; END IF;
END $guard$;
CREATE ROLE crankdoc_maintenance NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public,extensions TO crankdoc_maintenance;
DO $roles$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms'] LOOP
  EXECUTE format('GRANT SELECT ON public.%I TO crankdoc_maintenance',t);
  EXECUTE format('CREATE POLICY gcp_maintenance_read ON public.%I FOR SELECT TO crankdoc_maintenance USING (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['document_sources','document_chunks','extraction_jobs'] LOOP
  EXECUTE format('GRANT SELECT, INSERT ON public.%I TO crankdoc_maintenance',t);
  EXECUTE format('CREATE POLICY gcp_ingestion_read ON public.%I FOR SELECT TO crankdoc_maintenance USING (true)',t);
  EXECUTE format('CREATE POLICY gcp_ingestion_insert ON public.%I FOR INSERT TO crankdoc_maintenance WITH CHECK (true)',t);

 END LOOP;
END $roles$;
GRANT UPDATE(processing_status,processing_error,processed_at) ON public.document_sources TO crankdoc_maintenance;
GRANT UPDATE(status,result_data,error_message,prompt_tokens,completion_tokens,cost_usd,completed_at) ON public.extraction_jobs TO crankdoc_maintenance;
CREATE POLICY gcp_ingestion_update ON public.document_sources FOR UPDATE TO crankdoc_maintenance USING (true) WITH CHECK (true);
CREATE POLICY gcp_ingestion_update ON public.extraction_jobs FOR UPDATE TO crankdoc_maintenance USING (true) WITH CHECK (true);
GRANT EXECUTE ON FUNCTION public.match_document_chunks(vector,integer,uuid,text,text,text,double precision) TO crankdoc_maintenance;
-- No DELETE/TRUNCATE, no public catalogue writes and no workspace membership.
DO $verify$
BEGIN
 IF has_table_privilege('crankdoc_maintenance','public.app_users','SELECT') OR has_table_privilege('crankdoc_maintenance','public.garage_bikes','SELECT') OR has_table_privilege('crankdoc_maintenance','public.synced_diagnostic_jobs','SELECT')
 OR has_table_privilege('crankdoc_maintenance','public.motorcycles','INSERT') OR has_table_privilege('crankdoc_maintenance','public.document_chunks','DELETE') OR has_table_privilege('crankdoc_maintenance','public.document_chunks','UPDATE')
 OR has_table_privilege('crankdoc_catalogue','public.document_sources','INSERT') OR has_table_privilege('crankdoc_admin_read','public.document_sources','INSERT')
 OR NOT has_table_privilege('crankdoc_maintenance','public.document_chunks','INSERT') THEN RAISE EXCEPTION 'Unexpected maintenance access'; END IF;
END $verify$;
COMMIT;
