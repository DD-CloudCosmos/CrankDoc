-- Historical migration record, already applied to the production Supabase
-- project on 2026-12-22 (migration history version 20261222142224).
-- This is the exact applied SQL, supplementing migration 007. Do not replay
-- against production; this file records the deployed schema and grants.
DROP POLICY IF EXISTS "Public read access" ON public.document_sources;
DROP POLICY IF EXISTS "Public read access" ON public.document_chunks;
DROP POLICY IF EXISTS "Public read access" ON public.extraction_jobs;
UPDATE storage.buckets SET public = false WHERE id = 'service-manuals';
UPDATE public.document_sources SET file_path = regexp_replace(file_path, '^https?://[^/]+/storage/v1/object/public/service-manuals/', 'service-manuals/') WHERE file_path LIKE '%/storage/v1/object/public/service-manuals/%';
ALTER POLICY "Service role insert" ON public.document_sources TO service_role;
ALTER POLICY "Service role update" ON public.document_sources TO service_role;
ALTER POLICY "Service role delete" ON public.document_sources TO service_role;
ALTER POLICY "Service role insert" ON public.document_chunks TO service_role;
ALTER POLICY "Service role update" ON public.document_chunks TO service_role;
ALTER POLICY "Service role delete" ON public.document_chunks TO service_role;
ALTER POLICY "Service role insert" ON public.extraction_jobs TO service_role;
ALTER POLICY "Service role update" ON public.extraction_jobs TO service_role;
ALTER POLICY "Service role delete" ON public.extraction_jobs TO service_role;
REVOKE ALL PRIVILEGES ON TABLE public.document_sources, public.document_chunks, public.extraction_jobs FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.match_document_chunks(vector, integer, uuid, text, text, text, double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(vector, integer, uuid, text, text, text, double precision) TO service_role;
