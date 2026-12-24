import { Storage } from '@google-cloud/storage'
import { EMBEDDING_DIMENSIONS } from '../../src/lib/rag/rag.types'
import type { Db } from './database'
const tables=['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs'] as const
export async function verifyNativeData(db:Db) {
  const counts:Record<string,number>={}
  for(const name of tables)counts[name]=Number((await db.query<{n:string}>('SELECT count(*)::text AS n FROM public.'+name)).rows[0]?.n)
  const {rows:[vectors]}=await db.query<{min:number,max:number,nonzero:number}>('SELECT min(vector_dims(embedding)) AS min,max(vector_dims(embedding)) AS max,count(*) FILTER (WHERE vector_norm(embedding)>0)::int AS nonzero FROM public.document_chunks')
  if(counts.document_chunks>0&&(vectors.min!==EMBEDDING_DIMENSIONS||vectors.max!==EMBEDDING_DIMENSIONS||vectors.nonzero!==counts.document_chunks))throw Error('Native vector dimensions or norms are inconsistent')
  const {rows:[sample]}=await db.query<{matches:number}>("SELECT count(*)::int AS matches FROM (SELECT embedding FROM public.document_chunks WHERE vector_norm(embedding)>0 ORDER BY id LIMIT 1) q CROSS JOIN LATERAL public.match_document_chunks(q.embedding,3,NULL,NULL,NULL,NULL,0.99) m")
  if(counts.document_chunks>0&&sample.matches<1)throw Error('Existing stored embedding did not match in native search')
  const statuses=(await db.query<{processing_status:string,n:number}>('SELECT processing_status,count(*)::int AS n FROM public.document_sources GROUP BY processing_status ORDER BY processing_status')).rows
  return {counts,vectorDimensions:counts.document_chunks?vectors.min:null,nonzeroVectors:vectors.nonzero,selfMatchCount:sample.matches,statuses}
}
export async function verifyStorage(project:string,bucket:string){
  const [files]=await new Storage({projectId:project}).bucket(bucket).getFiles({prefix:'service-manuals/'})
  return {privateManualObjects:files.length,pdfObjects:files.filter(x=>x.name.toLowerCase().endsWith('.pdf')).length}
}
