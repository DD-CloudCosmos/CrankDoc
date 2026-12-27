import { withPrivateAdminRead } from './cloud-sql'
import { EMBEDDING_DIMENSIONS,type VectorSearchParams,type VectorSearchResult } from '@/lib/rag/rag.types'
import type { Database } from '@/types/database.types'
type MatchRow=Database['public']['Functions']['match_document_chunks']['Returns'][number]
export async function searchNativeDocumentChunks(params:VectorSearchParams):Promise<VectorSearchResult[]>{
  if(process.env.CRANKDOC_GCP_ADMIN_IAM_VERIFIED!=='true')throw new Error('Private document search unavailable')
  const {queryEmbedding,matchCount=10,filters={},similarityThreshold=0.5}=params
  if(!Array.isArray(queryEmbedding)||queryEmbedding.length!==EMBEDDING_DIMENSIONS||queryEmbedding.some(v=>!Number.isFinite(v)))throw new Error('Invalid vector query')
  if(!Number.isSafeInteger(matchCount)||matchCount<1||matchCount>100||!Number.isFinite(similarityThreshold)||similarityThreshold<0||similarityThreshold>1)throw new Error('Invalid vector search options')
  return withPrivateAdminRead(async db=>{
    const {rows}=await db.query<MatchRow>('SELECT * FROM public.match_document_chunks($1::vector,$2::integer,$3::uuid,$4::text,$5::text,$6::text,$7::double precision)',[JSON.stringify(queryEmbedding),matchCount,filters.motorcycleId??null,filters.make??null,filters.model??null,filters.contentType??null,similarityThreshold])
    return rows.map(row=>({id:row.id,content:row.content,sectionTitle:row.section_title,sectionHierarchy:row.section_hierarchy,pageNumbers:row.page_numbers,contentType:row.content_type,make:row.make,model:row.model,similarity:row.similarity}))
  })
}
