import Anthropic from '@anthropic-ai/sdk'
import { buildExtractionMessages,validateExtractionResult,TARGET_TABLE_MAP,EXTRACTION_TYPES,type ExtractionType } from '../../src/lib/rag/extractor'
import type { Db } from './database'
const model='claude-sonnet-4-20250514'
export async function prepareExtraction(db:Db,sourceId:string,type:ExtractionType,maxInputBytes:number){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(sourceId)||!EXTRACTION_TYPES.includes(type)||!Number.isSafeInteger(maxInputBytes)||maxInputBytes<1||maxInputBytes>200000)throw Error('Invalid extraction selection or input cap')
 const {rows:[source]}=await db.query<{make:string|null,model:string|null,year_start:number|null,year_end:number|null}>("SELECT make,model,year_start,year_end FROM public.document_sources WHERE id=$1 AND processing_status='completed'",[sourceId])
 if(!source)throw Error('Only completed sources can be extracted')
 const {rows:chunks}=await db.query<{id:string,content:string,content_type:string}>('SELECT id,content,content_type FROM public.document_chunks WHERE document_source_id=$1 ORDER BY chunk_index,id',[sourceId])
 if(!chunks.length)throw Error('No source chunks')
 const messages=buildExtractionMessages({documentSourceId:sourceId,extractionType:type,chunks:chunks.map(c=>({id:c.id,content:c.content,contentType:c.content_type})),metadata:{make:source.make??'Unknown',model:source.model??'Unknown',yearStart:source.year_start??0,yearEnd:source.year_end}})
 const inputBytes=Buffer.byteLength(messages.system+messages.user,'utf8')
 if(inputBytes>maxInputBytes)throw Error('Extraction input exceeds explicit cap')
 return {sourceId,type,chunks:chunks.map(c=>c.id),messages,inputBytes}
}
export type ExtractionPlan=Awaited<ReturnType<typeof prepareExtraction>>
export async function runExtraction(plan:ExtractionPlan){
 if(!process.env.ANTHROPIC_API_KEY)throw Error('Explicit Anthropic secret required')
 const client=new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY,maxRetries:0,timeout:60000})
 const response=await client.messages.create({model,max_tokens:4000,system:plan.messages.system,messages:[{role:'user',content:plan.messages.user}]})
 const body=response.content.find(c=>c.type==='text')
 let data:unknown
 try{data=JSON.parse((body?.text??'').trim().replace(/^\x60{3}json\s*|\s*\x60{3}$/g,''))}catch{return {status:'failed' as const,data:null,error:'Model output was not valid JSON',input:response.usage.input_tokens,output:response.usage.output_tokens}}
 const valid=validateExtractionResult(data,plan.type)
 return {status:valid.valid?'needs_review' as const:'failed' as const,data:valid.valid?data:null,error:valid.valid?null:'Structured output failed validation',input:response.usage.input_tokens,output:response.usage.output_tokens}
}
export async function createExtractionJob(db:Db,plan:ExtractionPlan){
 return (await db.query<{id:string}>("INSERT INTO public.extraction_jobs(document_source_id,extraction_type,target_table,status,chunks_used,llm_model) VALUES($1,$2,$3,'running',$4,$5) RETURNING id",[plan.sourceId,plan.type,TARGET_TABLE_MAP[plan.type],plan.chunks,model])).rows[0].id
}
export async function finishExtractionJob(db:Db,id:string,result:Awaited<ReturnType<typeof runExtraction>>){
 await db.query('UPDATE public.extraction_jobs SET status=$2,result_data=$3::jsonb,error_message=$4,prompt_tokens=$5,completion_tokens=$6,completed_at=now() WHERE id=$1 AND status=\'running\'',[id,result.status,JSON.stringify(result.data),result.error,result.input,result.output])
}
