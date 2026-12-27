import OpenAI from 'openai'
import { Storage } from '@google-cloud/storage'
import { createHash } from 'node:crypto'
import { parsePdf,parseManualEntry } from '../../src/lib/rag/documentParser'
import { chunkDocument,type ChunkResult } from '../../src/lib/rag/chunker'
import { EMBEDDING_DIMENSIONS } from '../../src/lib/rag/rag.types'
import type { Db } from './database'
import type { CatalogueItem } from './catalogue'
export const manualTypes=['service_manual','owners_manual','parts_catalog','tsb'] as const
export type ManualType=typeof manualTypes[number]
export type SourcePlan={key:string,title:string,sourceType:'pdf'|'scan'|'manual_entry'|'database',hash:string,make:string|null,model:string|null,yearStart:number|null,yearEnd:number|null,manualType:ManualType|null,motorcycleId:string|null,pages:number,chunks:ChunkResult[]}
export const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex')
export function validateManualInput(x:{object:string,generation:string,make:string,model:string,yearStart:number,yearEnd:number|null,type:string}) {
 if(!/^service-manuals\/[A-Za-z0-9][A-Za-z0-9 ._/-]{1,250}\.pdf$/i.test(x.object)||x.object.split('/').some(s=>s==='.'||s==='..'||!s)||!/^\d{1,24}$/.test(x.generation))throw Error('Require an exact private PDF object and immutable generation')
 if(!x.make.trim()||!x.model.trim()||x.make.length>120||x.model.length>120||!Number.isInteger(x.yearStart)||x.yearStart<1885||x.yearStart>2100||x.yearEnd!==null&&(!Number.isInteger(x.yearEnd)||x.yearEnd<x.yearStart||x.yearEnd>2100)||!manualTypes.includes(x.type as ManualType))throw Error('Invalid manual metadata')
}
export async function preparePrivatePdf(project:string,bucket:string,input:{object:string,generation:string,make:string,model:string,yearStart:number,yearEnd:number|null,type:string,motorcycleId:string|null},maxBytes:number):Promise<SourcePlan>{
 validateManualInput(input)
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64*1024*1024)throw Error('Invalid document byte limit')
 const file=new Storage({projectId:project}).bucket(bucket).file(input.object,{generation:input.generation})
 const [meta]=await file.getMetadata()
 if(String(meta.generation)!==input.generation||meta.contentType!=='application/pdf'||!Number.isSafeInteger(Number(meta.size))||Number(meta.size)<1||Number(meta.size)>maxBytes)throw Error('PDF generation, MIME or size mismatch')
 const [buffer]=await file.download({validation:'crc32c'})
 if(buffer.length!==Number(meta.size)||buffer.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid PDF bytes')
 const doc=await parsePdf(buffer)
 if(!doc.pages.length||doc.pages.some(p=>p.isScanned))throw Error('PDF has scanned or unreadable pages; review OCR outside this pipeline')
 const chunks=chunkDocument(doc.pages,{make:input.make,model:input.model,yearStart:input.yearStart,yearEnd:input.yearEnd,manualType:input.type})
 if(!chunks.length)throw Error('No usable text chunks')
 return {key:'gs://'+bucket+'/'+input.object+'#'+input.generation,title:doc.title.slice(0,500),sourceType:'pdf',hash:hash(buffer),make:input.make,model:input.model,yearStart:input.yearStart,yearEnd:input.yearEnd,manualType:input.type as ManualType,motorcycleId:input.motorcycleId,pages:doc.totalPages,chunks}
}
export async function prepareCatalogue(item:CatalogueItem):Promise<SourcePlan>{
 const doc=await parseManualEntry(item.text,item.title)
 const chunks=chunkDocument(doc.pages,{make:item.make??'General',model:item.model??'All Models',yearStart:item.yearStart??0,yearEnd:item.yearEnd,manualType:'database'}).map(x=>item.contentType?{...x,contentType:item.contentType}:x)
 if(!chunks.length)throw Error('No usable catalogue chunks')
 return {key:item.key,title:item.title,sourceType:'database',hash:hash(item.text),make:item.make,model:item.model,yearStart:item.yearStart,yearEnd:item.yearEnd,manualType:null,motorcycleId:item.motorcycleId,pages:1,chunks}
}
export function planSummary(plan:SourcePlan){return {sourceType:plan.sourceType,pages:plan.pages,chunks:plan.chunks.length,inputBytes:plan.chunks.reduce((n,c)=>n+Buffer.byteLength(c.content,'utf8'),0)}}
export function validateEmbeddings(plan:SourcePlan,embeddings:number[][]){
 if(embeddings.length!==plan.chunks.length||embeddings.some(e=>e.length!==EMBEDDING_DIMENSIONS||e.some(v=>!Number.isFinite(v))||!e.some(v=>v!==0)))throw Error('Incomplete or incompatible embedding response')
}
export async function getEmbeddings(plan:SourcePlan,maxInputBytes:number){
 if(!Number.isSafeInteger(maxInputBytes)||maxInputBytes<1||maxInputBytes>500000||planSummary(plan).inputBytes>maxInputBytes||!process.env.OPENAI_API_KEY)throw Error('Explicit approved input limit and OpenAI secret required')
 const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0,timeout:60000})
 const embeddings:number[][]=[];let totalTokens=0
 for(let i=0;i<plan.chunks.length;i+=50){
  const batch=plan.chunks.slice(i,i+50);const response=await client.embeddings.create({model:'text-embedding-3-small',dimensions:EMBEDDING_DIMENSIONS,input:batch.map(c=>c.content)})
  const rows=[...response.data].sort((a,b)=>a.index-b.index);if(rows.length!==batch.length||rows.some((r,index)=>r.index!==index))throw Error('Embedding response indices do not match request')
  embeddings.push(...rows.map(r=>r.embedding));totalTokens+=response.usage.total_tokens
 }
 validateEmbeddings(plan,embeddings)
 return {embeddings,totalTokens}
}
export async function sourceExists(db:Db,key:string,digest:string|null){
 const {rows}=await db.query<{n:number}>('SELECT count(*)::int AS n FROM public.document_sources WHERE file_path=$1 OR ($2::text IS NOT NULL AND file_hash=$2)',[key,digest])
 return rows[0].n>0
}
// A failure rolls back the complete source and every chunk. No partial status or stale rows.
export async function storeCompletedSource(db:Db,plan:SourcePlan,embeddings:number[][]){
 validateEmbeddings(plan,embeddings)
 // Coordinate duplicate concurrent imports without changing the existing source schema.
 await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[plan.key])
 await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))",[plan.hash])
 if(await sourceExists(db,plan.key,plan.hash))return {inserted:0,duplicate:true}
 const {rows:[source]}=await db.query<{id:string}>(`INSERT INTO public.document_sources(title,source_type,file_path,file_hash,motorcycle_id,make,model,year_start,year_end,manual_type,total_pages,processing_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'processing') RETURNING id`,[plan.title,plan.sourceType,plan.key,plan.hash,plan.motorcycleId,plan.make,plan.model,plan.yearStart,plan.yearEnd,plan.manualType,plan.pages])
 for(let i=0;i<plan.chunks.length;i++){const c=plan.chunks[i];await db.query('INSERT INTO public.document_chunks(document_source_id,chunk_index,content,content_length,embedding,motorcycle_id,make,model,section_title,section_hierarchy,page_numbers,content_type) VALUES($1,$2,$3,$4,$5::vector,$6,$7,$8,$9,$10,$11,$12)',[source.id,i,c.content,c.contentLength,JSON.stringify(embeddings[i]),plan.motorcycleId,plan.make,plan.model,c.sectionTitle,c.sectionHierarchy,c.pageNumbers,c.contentType])}
 await db.query("UPDATE public.document_sources SET processing_status='completed',processed_at=now(),processing_error=NULL WHERE id=$1",[source.id])
 return {inserted:plan.chunks.length,duplicate:false}
}
