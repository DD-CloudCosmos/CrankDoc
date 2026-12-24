-- Curated catalogue changes only. This is separate from document ingestion,
-- rider workspace and private admin roles. Apply only to the native target.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR to_regclass('public.app_users') IS NULL OR COALESCE(current_setting('crankdoc.migration_target',true),'') NOT IN ('gcp-staging','gcp-production-approved')
 THEN RAISE EXCEPTION 'Missing native target guard'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='crankdoc_reference_operator') THEN RAISE EXCEPTION 'Reference role already exists; inspect migration state'; END IF;
END $guard$;
CREATE ROLE crankdoc_reference_operator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO crankdoc_reference_operator;
DO $roles$
DECLARE t text; cols text;
BEGIN
 FOR t,cols IN SELECT * FROM (VALUES
  ('motorcycles','make,model,year_start,year_end,engine_type,displacement_cc,category,image_url,generation,fuel_system,dry_weight_kg,horsepower,torque_nm,fuel_capacity_liters,oil_capacity_liters,coolant_capacity_liters,valve_clearance_intake,valve_clearance_exhaust,spark_plug,tire_front,tire_rear'),
  ('diagnostic_trees','motorcycle_id,title,description,category,difficulty,tree_data'),
  ('dtc_codes','code,description,category,common_causes,severity,subcategory,applies_to_makes,manufacturer,system,diagnostic_method,fix_reference'),
  ('service_intervals','motorcycle_id,service_name,interval_miles,interval_km,interval_months,description,torque_spec,fluid_spec'),
  ('technical_documents','motorcycle_id,title,doc_type,description,file_url,file_type,source_attribution'),
  ('motorcycle_images','motorcycle_id,image_url,alt_text,is_primary,source_attribution'),
  ('recalls','nhtsa_campaign_number,data_source,manufacturer,make,model,model_year,component,summary,consequence,remedy,notes,report_received_date,park_it,park_outside'),
  ('glossary_terms','term,slug,definition,category,subcategory,aliases,related_terms,illustration_url,applies_to,difficulty')
 ) v(table_name,columns) LOOP
  EXECUTE format('GRANT SELECT, INSERT ON public.%I TO crankdoc_reference_operator',t);
  EXECUTE format('GRANT UPDATE (%s) ON public.%I TO crankdoc_reference_operator',cols,t);
  EXECUTE format('CREATE POLICY gcp_reference_operator_read ON public.%I FOR SELECT TO crankdoc_reference_operator USING (true)',t);
  EXECUTE format('CREATE POLICY gcp_reference_operator_insert ON public.%I FOR INSERT TO crankdoc_reference_operator WITH CHECK (true)',t);
  EXECUTE format('CREATE POLICY gcp_reference_operator_update ON public.%I FOR UPDATE TO crankdoc_reference_operator USING (true) WITH CHECK (true)',t);
 END LOOP;
END $roles$;
DO $verify$
BEGIN
 IF has_table_privilege('crankdoc_reference_operator','public.app_users','SELECT') OR has_table_privilege('crankdoc_reference_operator','public.garage_bikes','SELECT') OR has_table_privilege('crankdoc_reference_operator','public.synced_diagnostic_jobs','SELECT') OR has_table_privilege('crankdoc_reference_operator','public.document_chunks','SELECT')
 OR has_table_privilege('crankdoc_reference_operator','public.motorcycles','DELETE') OR has_column_privilege('crankdoc_reference_operator','public.motorcycles','id','UPDATE')
 OR NOT has_table_privilege('crankdoc_reference_operator','public.motorcycles','INSERT') THEN RAISE EXCEPTION 'Unexpected reference operator privileges'; END IF;
END $verify$;
COMMIT;
