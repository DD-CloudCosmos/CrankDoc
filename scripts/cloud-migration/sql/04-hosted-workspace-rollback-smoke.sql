-- Isolated Cloud SQL staging, explicitly rolled back. No source or production
-- use; no real rider records, no persistent fixtures, no API or IAP changes.
BEGIN;
SET LOCAL crankdoc.migration_target = 'gcp-staging';
DO $guard$
BEGIN
 IF current_database()<>'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL
 OR to_regclass('public.app_users') IS NULL OR current_setting('crankdoc.migration_target',true)<>'gcp-staging'
 THEN RAISE EXCEPTION 'Not a staging workspace target'; END IF;
END $guard$;
SET LOCAL ROLE crankdoc_workspace;
DO $smoke$
DECLARE
 uid_a text:='qa-native-hosted-rollback-20261224-A';
 uid_b text:='qa-native-hosted-rollback-20261224-B';
 owner_a uuid; owner_b uuid;
 model_id uuid; guide_id uuid; guide_title text; make_name text; model_name text;
 bike_id uuid:=gen_random_uuid(); job_id uuid:=gen_random_uuid(); n bigint; r integer;
 fixture_progress jsonb:=jsonb_build_object('history',jsonb_build_array('start'),'observations','{}'::jsonb,
 'outcome','unconfirmed','outcomeNote','','revision','a123','startedAt','2026-12-24T00:00:00Z','updatedAt','2026-12-24T00:00:00Z');
BEGIN
 PERFORM set_config('crankdoc.identity_uid',uid_a,true);
 IF EXISTS(SELECT 1 FROM public.app_users) THEN RAISE EXCEPTION 'Fixture owner unexpectedly exists'; END IF;
 INSERT INTO public.app_users(identity_uid) VALUES(uid_a) RETURNING id INTO owner_a;
 IF public.crankdoc_current_owner() IS DISTINCT FROM owner_a THEN RAISE EXCEPTION 'Owner A mapping failed'; END IF;
 SELECT d.id,d.title,m.id,m.make,m.model INTO guide_id,guide_title,model_id,make_name,model_name
 FROM public.diagnostic_trees d JOIN public.motorcycles m ON m.id=d.motorcycle_id
 WHERE jsonb_typeof(d.tree_data->'nodes')='array'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(d.tree_data->'nodes') x WHERE x->>'id'='start')
 ORDER BY d.id LIMIT 1;
 IF guide_id IS NULL THEN RAISE EXCEPTION 'No valid staging guide fixture'; END IF;
 INSERT INTO public.garage_bikes(id,owner_id,motorcycle_id,make,model,nickname)
 VALUES(bike_id,owner_a,model_id,make_name,model_name,'ROLLBACK QA ONLY');
 INSERT INTO public.synced_diagnostic_jobs(id,owner_id,garage_bike_id,catalogue_bike_id,guide_id,title,bike_name,guide_scope,progress)
 VALUES(job_id,owner_a,bike_id,model_id,guide_id,guide_title,'ROLLBACK QA ONLY','model-specific',fixture_progress);
 SELECT revision INTO r FROM public.synced_diagnostic_jobs WHERE id=job_id;
 IF r IS DISTINCT FROM 1 OR NOT EXISTS(SELECT 1 FROM public.garage_bikes WHERE id=bike_id) THEN RAISE EXCEPTION 'Initial write/read failed'; END IF;
 UPDATE public.synced_diagnostic_jobs SET revision=revision+1,progress=jsonb_set(progress,'{outcomeNote}','"QA session save"') WHERE id=job_id AND revision=1 RETURNING revision INTO r;
 IF r IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Revision save failed'; END IF;
 UPDATE public.synced_diagnostic_jobs SET revision=revision+1 WHERE id=job_id AND revision=1;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Stale revision incorrectly accepted'; END IF;
 PERFORM set_config('crankdoc.identity_uid',uid_b,true);
 IF EXISTS(SELECT 1 FROM public.app_users) THEN RAISE EXCEPTION 'Fixture B unexpectedly exists'; END IF;
 INSERT INTO public.app_users(identity_uid) VALUES(uid_b) RETURNING id INTO owner_b;
 IF owner_a=owner_b OR public.crankdoc_current_owner() IS DISTINCT FROM owner_b THEN RAISE EXCEPTION 'Owner B mapping failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.garage_bikes WHERE id=bike_id) OR EXISTS(SELECT 1 FROM public.synced_diagnostic_jobs WHERE id=job_id) THEN RAISE EXCEPTION 'Cross-owner visibility'; END IF;
 UPDATE public.synced_diagnostic_jobs SET revision=3 WHERE id=job_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Cross-owner write accepted'; END IF;
 BEGIN
   INSERT INTO public.garage_bikes(id,owner_id,make,model) VALUES(gen_random_uuid(),owner_a,'QA','QA');
   RAISE EXCEPTION 'Forged owner accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('crankdoc.identity_uid',uid_a,true);
 SELECT revision INTO r FROM public.synced_diagnostic_jobs WHERE id=job_id AND progress->>'outcomeNote'='QA session save';
 IF r IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Returning owner could not read saved revision'; END IF;
END $smoke$;
ROLLBACK;

-- A second transaction verifies neither synthetic owner survived rollback.
BEGIN;
SET LOCAL ROLE crankdoc_workspace;
DO $clean$
BEGIN
 PERFORM set_config('crankdoc.identity_uid','qa-native-hosted-rollback-20261224-A',true);
 IF EXISTS(SELECT 1 FROM public.app_users) THEN RAISE EXCEPTION 'Fixture owner A remained after rollback'; END IF;
 PERFORM set_config('crankdoc.identity_uid','qa-native-hosted-rollback-20261224-B',true);
 IF EXISTS(SELECT 1 FROM public.app_users) THEN RAISE EXCEPTION 'Fixture owner B remained after rollback'; END IF;
END $clean$;
ROLLBACK;
