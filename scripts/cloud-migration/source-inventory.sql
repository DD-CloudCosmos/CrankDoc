-- Read-only preflight against source database. Counts only; no contents.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT current_setting('server_version') AS pg_version, pg_database_size(current_database()) AS bytes;
SELECT extname, extversion FROM pg_extension ORDER BY extname;
SELECT 'motorcycles' AS relation,count(*) FROM public.motorcycles
UNION ALL SELECT 'diagnostic_trees',count(*) FROM public.diagnostic_trees
UNION ALL SELECT 'dtc_codes',count(*) FROM public.dtc_codes
UNION ALL SELECT 'service_intervals',count(*) FROM public.service_intervals
UNION ALL SELECT 'technical_documents',count(*) FROM public.technical_documents
UNION ALL SELECT 'motorcycle_images',count(*) FROM public.motorcycle_images
UNION ALL SELECT 'recalls',count(*) FROM public.recalls
UNION ALL SELECT 'glossary_terms',count(*) FROM public.glossary_terms
UNION ALL SELECT 'document_sources',count(*) FROM public.document_sources
UNION ALL SELECT 'document_chunks',count(*) FROM public.document_chunks
UNION ALL SELECT 'extraction_jobs',count(*) FROM public.extraction_jobs
UNION ALL SELECT 'auth_users',count(*) FROM auth.users;
SELECT b.id AS namespace, b.public, count(o.id) AS objects,
  COALESCE(sum(CASE WHEN o.metadata->>'size' ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint ELSE 0 END),0) AS bytes
FROM storage.buckets b LEFT JOIN storage.objects o ON o.bucket_id=b.id
GROUP BY b.id,b.public ORDER BY b.id;
COMMIT;
