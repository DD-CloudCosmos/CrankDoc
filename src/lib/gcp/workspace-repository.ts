import { randomUUID } from 'node:crypto'
import { withWorkspace } from './cloud-sql'
import { newJob, type DiagnosticJob } from '@/lib/diagnosticJob'
import { fail, success, isUuid, nullableId, validateSyncedJob, archiveProgress, type Result, type GarageBike, type GarageBikeInput, type SyncedDiagnosticJob, type SyncedJobSummary, type WorkspaceResult, type CreateSyncedJobInput, type DiagnosticArchive } from '@/lib/syncedGarage'
import type { Database, DecisionTreeData } from '@/types/database.types'
import type { PoolClient } from 'pg'

type Db=Pick<PoolClient,'query'>
type BikeRow=Database['public']['Tables']['garage_bikes']['Row']
type JobRow=Database['public']['Tables']['synced_diagnostic_jobs']['Row']
type ModelRow=Database['public']['Tables']['motorcycles']['Row']
type GuideRow=Pick<Database['public']['Tables']['diagnostic_trees']['Row'],'id'|'title'|'motorcycle_id'|'tree_data'>
const bikes='id,owner_id,motorcycle_id,make,model,year,nickname,created_at'
const summaries='id,owner_id,garage_bike_id,catalogue_bike_id,guide_id,title,bike_name,guide_scope,revision,started_at,updated_at,outcome,steps'
const jobs=summaries+',progress'
const notFound=()=>fail('not_found','This item is unavailable in your garage.')
const conflict=()=>fail('conflict','This diagnosis changed on another device. Reload before saving again.')
const invalid=(error:string)=>fail('invalid',error)
const unavailable=()=>fail('unavailable','Could not reach your garage. Try again.')
const needsLogin=()=>fail('unauthorized','Sign in again to access your own garage.')
function dbError(error:unknown) {
  if(error instanceof Error&&['Sign in to your private workspace','Workspace owner changed'].includes(error.message))return needsLogin()
  if(error&&typeof error==='object'&&'code' in error&&error.code==='23503')return fail('conflict','This item is still linked to saved diagnostic cases.')
  return unavailable()
}
const iso=(value:string)=>new Date(value).toISOString()
const bikeView=(r:BikeRow):GarageBike=>({id:r.id,catalogueBikeId:r.motorcycle_id,make:r.make,model:r.model,year:r.year,nickname:r.nickname,createdAt:iso(r.created_at)})
const summaryView=(r:Omit<JobRow,'progress'>):SyncedJobSummary=>({id:r.id,garageBikeId:r.garage_bike_id,catalogueBikeId:r.catalogue_bike_id,guideId:r.guide_id,title:r.title,bikeName:r.bike_name,guideScope:r.guide_scope,revision:r.revision,startedAt:iso(r.started_at),updatedAt:iso(r.updated_at),outcome:r.outcome,steps:r.steps})
function jobView(r:JobRow,job:DiagnosticJob):SyncedDiagnosticJob{
  const {outcome:_,steps:__,...summary}=summaryView(r);void _;void __;return {...summary,job}
}
async function guideFor(db:Db,id:string){
 const row=(await db.query<GuideRow>('SELECT id,title,motorcycle_id,tree_data FROM public.diagnostic_trees WHERE id=$1',[id])).rows[0]
 if(!row)return fail('not_found','This diagnostic guide is unavailable.')
 const tree=row.tree_data as unknown as DecisionTreeData
 if(!tree||!Array.isArray(tree.nodes)||!tree.nodes.some(node=>node.id==='start'))return invalid('This guide cannot be used right now.')
 return success({...row,tree})
}
const bikeFor=async(db:Db,owner:string,id:string)=>(await db.query<BikeRow>('SELECT '+bikes+' FROM public.garage_bikes WHERE owner_id=$1 AND id=$2',[owner,id])).rows[0]??null
const jobFor=async(db:Db,owner:string,id:string)=>(await db.query<JobRow>('SELECT '+jobs+' FROM public.synced_diagnostic_jobs WHERE owner_id=$1 AND id=$2',[owner,id])).rows[0]??null
const clean=(input:unknown,max:number)=>typeof input==='string'&&input.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(input)?input.trim():null
async function bikeValues(db:Db,input:GarageBikeInput){
 if(!input||!nullableId(input.catalogueBikeId))return invalid('Choose a valid model or add your own bike.')
 const year=input.year??null,nickname=clean(input.nickname??'',80)
 if(year!==null&&(!Number.isInteger(year)||year<1885||year>2100))return invalid('Enter a valid model year.')
 if(nickname===null)return invalid('Nickname must be 80 characters or fewer.')
 let make=clean(input.make??'',120),model=clean(input.model??'',120)
 if(input.catalogueBikeId){
   const catalog=(await db.query<ModelRow>('SELECT make,model,year_start,year_end FROM public.motorcycles WHERE id=$1',[input.catalogueBikeId])).rows[0]
   if(!catalog)return fail('not_found','That catalogue model is no longer available.')
   if(year!==null&&(year<catalog.year_start||(catalog.year_end!==null&&year>catalog.year_end)))return invalid('That year is outside this catalogue model’s listed range.')
   make=clean(catalog.make,120);model=clean(catalog.model,120)
 }
 if(!make||!model)return invalid('Enter a make and model.')
 return success({motorcycle_id:input.catalogueBikeId,make,model,year,nickname})
}
async function readJob(db:Db,row:JobRow):Promise<Result<SyncedDiagnosticJob>>{
 const guide=await guideFor(db,row.guide_id);if(!guide.ok)return guide
 if(guide.data.motorcycle_id!==(row.guide_scope==='model-specific'?row.catalogue_bike_id:null))return fail('conflict','The guide’s model scope has changed. Your saved record is not overwritten.')
 const validated=validateSyncedJob(row.progress,guide.data.tree)
 return validated.ok?success(jobView(row,validated.data)):validated
}
export async function nativeWorkspace(expectedOwner?:string):Promise<WorkspaceResult>{
 try {return await withWorkspace(expectedOwner??null,async(db,owner)=>{
  const [a,b]=await Promise.all([db.query<BikeRow>('SELECT '+bikes+' FROM public.garage_bikes WHERE owner_id=$1 ORDER BY created_at DESC,id',[owner]),db.query<Omit<JobRow,'progress'>>('SELECT '+summaries+' FROM public.synced_diagnostic_jobs WHERE owner_id=$1 ORDER BY updated_at DESC,id LIMIT 100',[owner])])
  return {ok:true,ownerId:owner,bikes:a.rows.map(bikeView),jobs:b.rows.map(summaryView)}
 })}catch(error){return dbError(error)}
}
export async function nativeSaveBike(id:string|null,input:GarageBikeInput,expectedOwner:string):Promise<Result<GarageBike>>{
 if(!isUuid(expectedOwner))return needsLogin()
 if(id!==null&&!isUuid(id))return notFound()
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  if(id&&!await bikeFor(db,owner,id))return notFound()
  const v=await bikeValues(db,input);if(!v.ok)return v
  const {motorcycle_id,make,model,year,nickname}=v.data
  const result=id?await db.query<BikeRow>('UPDATE public.garage_bikes SET motorcycle_id=$3,make=$4,model=$5,year=$6,nickname=$7 WHERE owner_id=$1 AND id=$2 RETURNING '+bikes,[owner,id,motorcycle_id,make,model,year,nickname]):await db.query<BikeRow>('INSERT INTO public.garage_bikes(owner_id,id,motorcycle_id,make,model,year,nickname) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING '+bikes,[owner,randomUUID(),motorcycle_id,make,model,year,nickname])
  return result.rows[0]?success(bikeView(result.rows[0])):notFound()
 })}catch(error){return dbError(error)}
}
export async function nativeDeleteBike(id:string,expectedOwner:string):Promise<Result<{id:string}>>{
 if(!isUuid(expectedOwner))return needsLogin();if(!isUuid(id))return notFound()
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const {rows}=await db.query<{id:string}>('DELETE FROM public.garage_bikes WHERE owner_id=$1 AND id=$2 RETURNING id',[owner,id])
  return rows[0]?success(rows[0]):notFound()
 })}catch(error){return dbError(error)}
}
export async function nativeCreateJob(input:CreateSyncedJobInput,expectedOwner:string):Promise<Result<SyncedDiagnosticJob>>{
 if(!isUuid(expectedOwner))return needsLogin()
 if(!input||!isUuid(input.guideId)||!nullableId(input.garageBikeId)||!nullableId(input.catalogueBikeId)||(input.requestId!==undefined&&!isUuid(input.requestId)))return invalid('Choose a valid guide and bike context.')
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const id=input.requestId??randomUUID()
  const guide=await guideFor(db,input.guideId);if(!guide.ok)return guide
  const scope=guide.data.motorcycle_id===null?'general':'model-specific'
  let modelId=input.catalogueBikeId,name:string|null=null
  if(input.garageBikeId){
    const bike=await bikeFor(db,owner,input.garageBikeId);if(!bike)return notFound()
    if(modelId!==null&&modelId!==bike.motorcycle_id)return invalid('The selected catalogue model does not match your bike.')
    modelId=bike.motorcycle_id
    const label=bike.make+' '+bike.model+(bike.year?' · '+bike.year:'')
    name=bike.nickname?bike.nickname+' · '+label:label
  }
  if(scope==='model-specific'&&guide.data.motorcycle_id!==modelId)return invalid('This model-specific guide does not match the selected bike.')
  if(modelId&&!name){
   const row=(await db.query<ModelRow>('SELECT make,model FROM public.motorcycles WHERE id=$1',[modelId])).rows[0]
   if(!row)return notFound()
   name=row.make+' '+row.model
  }
  const prior=input.requestId?await jobFor(db,owner,id):null
  const same=(row:JobRow)=>row.guide_id===input.guideId&&row.garage_bike_id===input.garageBikeId&&row.catalogue_bike_id===modelId
  if(prior)return same(prior)?readJob(db,prior):conflict()
  const checked=validateSyncedJob(input.job??newJob(guide.data.tree),guide.data.tree);if(!checked.ok)return checked
  const progress={...checked.data,updatedAt:new Date().toISOString()}
  // ON CONFLICT DO NOTHING keeps the transaction usable for a verified
  // same-owner idempotent retry; unknown/foreign duplicate returns conflict.
  const result=await db.query<JobRow>('INSERT INTO public.synced_diagnostic_jobs(id,owner_id,garage_bike_id,catalogue_bike_id,guide_id,title,bike_name,guide_scope,progress,revision,started_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,1,$10,$11) ON CONFLICT(id) DO NOTHING RETURNING '+jobs,[id,owner,input.garageBikeId,modelId,input.guideId,guide.data.title,name,scope,JSON.stringify(progress),progress.startedAt,progress.updatedAt])
  if(result.rows[0])return success(jobView(result.rows[0],progress))
  const existing=await jobFor(db,owner,id)
  return existing&&same(existing)?readJob(db,existing):conflict()
 })}catch(error){return dbError(error)}
}
export async function nativeLoadJob(id:string,expectedOwner:string):Promise<Result<SyncedDiagnosticJob>>{
 if(!isUuid(expectedOwner))return needsLogin();if(!isUuid(id))return notFound()
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const row=await jobFor(db,owner,id)
  return row?readJob(db,row):notFound()
 })}catch(error){return dbError(error)}
}
export async function nativeSaveJob(id:string,revision:number,job:DiagnosticJob,expectedOwner:string):Promise<Result<SyncedDiagnosticJob>>{
 if(!isUuid(expectedOwner))return needsLogin();if(!isUuid(id))return notFound()
 if(!Number.isSafeInteger(revision)||revision<1||revision>=2147483647)return invalid('Invalid saved revision.')
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const row=await jobFor(db,owner,id);if(!row)return notFound()
  if(row.revision!==revision)return conflict()
  const previous=await readJob(db,row);if(!previous.ok)return previous
  const guide=await guideFor(db,row.guide_id);if(!guide.ok)return guide
  const checked=validateSyncedJob(job,guide.data.tree);if(!checked.ok)return checked
  const progress={...checked.data,startedAt:previous.data.job.startedAt,updatedAt:new Date().toISOString()}
  const result=await db.query<JobRow>('UPDATE public.synced_diagnostic_jobs SET progress=$3::jsonb,revision=revision+1,updated_at=$4 WHERE owner_id=$1 AND id=$2 AND revision=$5 RETURNING '+jobs,[owner,id,JSON.stringify(progress),progress.updatedAt,revision])
  return result.rows[0]?success(jobView(result.rows[0],progress)):conflict()
 })}catch(error){return dbError(error)}
}
export async function nativeDeleteJob(id:string,expectedOwner:string):Promise<Result<{id:string}>>{
 if(!isUuid(expectedOwner))return needsLogin();if(!isUuid(id))return notFound()
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const {rows}=await db.query<{id:string}>('DELETE FROM public.synced_diagnostic_jobs WHERE owner_id=$1 AND id=$2 RETURNING id',[owner,id])
  return rows[0]?success(rows[0]):notFound()
 })}catch(error){return dbError(error)}
}
export async function nativeArchiveJob(id:string,expectedOwner:string):Promise<Result<DiagnosticArchive>>{
 if(!isUuid(expectedOwner))return needsLogin();if(!isUuid(id))return notFound()
 try{return await withWorkspace(expectedOwner,async(db,owner)=>{
  const row=await jobFor(db,owner,id);if(!row)return notFound()
  const progress=archiveProgress(row.progress);if(!progress.ok)return progress
  return success({schemaVersion:1,exportedAt:new Date().toISOString(),record:jobView(row,progress.data),notice:'Rider-recorded diagnostic history from the saved guide revision, not validated against the current guide. Not a certified diagnosis or evidence of roadworthiness.'})
 })}catch(error){return dbError(error)}
}
