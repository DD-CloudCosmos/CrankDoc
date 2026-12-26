// @vitest-environment node
import {describe,it,expect,vi,beforeAll,afterAll} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {buildReferenceQuery} from './reference-query'
const mocks=vi.hoisted(()=>({withWorkspace:vi.fn()}))
vi.mock('./cloud-sql',()=>mocks)
import {nativeWorkspace,nativeSaveBike,nativeCreateJob,nativeSaveJob,nativeLoadJob,nativeDeleteBike,nativeArchiveJob,nativeDeleteJob} from './workspace-repository'
import {guideRevision} from '@/lib/diagnosticJob'
import type {DecisionTreeData} from '@/types/database.types'
const db=new PGlite()
const model='00000000-0000-0000-0000-000000000003',guide='00000000-0000-0000-0000-000000000004',requestId='00000000-0000-0000-0000-000000000006'
const tree={nodes:[{id:'start',type:'question',text:'Question',options:[{next:'check',text:'Yes'}]},{id:'check',type:'check',text:'Check',next:'end'},{id:'end',type:'solution',text:'End'}]} as unknown as DecisionTreeData
let current='firebase-owner-a'
beforeAll(async()=>{
 await db.exec(`CREATE DOMAIN public.vector AS text; CREATE TABLE public.motorcycles(id uuid primary key,make text,model text,year_start integer,year_end integer,category text,generation text); CREATE TABLE public.diagnostic_trees(id uuid primary key,motorcycle_id uuid,title text,description text,category text,tree_data jsonb);
 CREATE TABLE public.dtc_codes(id int); CREATE TABLE public.service_intervals(id int); CREATE TABLE public.technical_documents(id int); CREATE TABLE public.motorcycle_images(id int); CREATE TABLE public.recalls(id int); CREATE TABLE public.glossary_terms(id int); CREATE TABLE public.document_sources(id int); CREATE TABLE public.document_chunks(id int); CREATE TABLE public.extraction_jobs(id int);
 CREATE FUNCTION public.match_document_chunks(vector,integer,uuid,text,text,text,double precision) RETURNS integer LANGUAGE sql SECURITY INVOKER AS $$SELECT count(*)::int FROM public.document_chunks$$;
 INSERT INTO public.motorcycles VALUES ('${model}','Honda','CB1000R',2008,2017,'naked','SC60'); INSERT INTO public.diagnostic_trees VALUES ('${guide}','${model}','No start','Engine fails to start','electrical','${JSON.stringify(tree)}');
 SET crankdoc.migration_target='gcp-staging';`)
 for(const file of ['01-native-access.sql','02-native-workspace.sql'])await db.exec(readFileSync(new URL('../../../scripts/cloud-migration/sql/'+file,import.meta.url),'utf8'))
 mocks.withWorkspace.mockImplementation(async(expectedOwner:string|null,work:(db:unknown,id:string)=>Promise<unknown>)=>{
  await db.exec('BEGIN; SET LOCAL ROLE crankdoc_workspace')
  try{
    await db.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[current])
    await db.query('INSERT INTO public.app_users(identity_uid) VALUES($1) ON CONFLICT(identity_uid) DO NOTHING',[current])
    const {rows}=await db.query<{id:string}>('SELECT public.crankdoc_current_owner() AS id')
    if(expectedOwner!==null&&rows[0].id!==expectedOwner)throw new Error('Workspace owner changed')
    const result=await work(db,rows[0].id)
    await db.exec('COMMIT')
    return result
  }catch(error){await db.exec('ROLLBACK');throw error}
 })
},20000)
afterAll(async()=>db.close())
describe('native workspace repository with PostgreSQL security and real SQL',()=>{
 it('runs owner-specific bike/case, idempotent retry, conflicting save, archive and deletion without crossing owners',async()=>{
   const workspace=await nativeWorkspace();if(!workspace.ok)throw Error(workspace.error)
   const owner=workspace.ownerId
   const bike=await nativeSaveBike(null,{catalogueBikeId:model,year:2009,nickname:'Weekend'},owner)
   if(!bike.ok)throw Error(bike.error)
   const input={garageBikeId:bike.data.id,catalogueBikeId:model,guideId:guide,requestId}
   const created=await nativeCreateJob(input,owner);if(!created.ok)throw Error(created.error)
   expect(created.data.revision).toBe(1)
   const canonical=(await db.query<{row:{tree_data:DecisionTreeData}}>('SELECT to_jsonb(t) AS row FROM public.diagnostic_trees t WHERE id=$1',[guide])).rows[0].row.tree_data
   expect(guideRevision(canonical)).toBe(created.data.job.revision)
   const again=await nativeCreateJob(input,owner);expect(again.ok&&again.data.id).toBe(created.data.id)
   const next={...created.data.job,history:['start','check'],observations:{check:'12.4 V'}}
   const saved=await nativeSaveJob(created.data.id,1,next,owner);if(!saved.ok)throw Error(saved.error)
   expect(saved.data.revision).toBe(2)
   expect((await nativeSaveJob(created.data.id,1,next,owner)).ok).toBe(false)
   expect((await nativeDeleteBike(bike.data.id,owner)).ok).toBe(false)
   current='firebase-owner-b'
   const other=await nativeWorkspace();if(!other.ok)throw Error(other.error)
   expect(other.bikes).toHaveLength(0)
   expect((await nativeLoadJob(created.data.id,other.ownerId)).ok).toBe(false)
   expect((await nativeArchiveJob(created.data.id,other.ownerId)).ok).toBe(false)
   expect((await nativeLoadJob(created.data.id,owner)).ok).toBe(false)
   expect((await nativeCreateJob(input,other.ownerId)).ok).toBe(false)
   current='firebase-owner-a'
   const archived=await nativeArchiveJob(created.data.id,owner);expect(archived.ok&&archived.data.record.job.observations.check).toBe('12.4 V')
   expect((await nativeDeleteJob(created.data.id,owner)).ok).toBe(true)
   expect((await nativeDeleteBike(bike.data.id,owner)).ok).toBe(true)
 })
 it('executes safe structured public search literally against PostgreSQL',async()=>{
   await db.exec('BEGIN READ ONLY; SET LOCAL ROLE crankdoc_catalogue')
   try{
    const good=buildReferenceQuery('motorcycles',{search:{terms:['Honda','CB1000R'],columns:['make','model']},count:true})
    expect((await db.query(good.sql,good.values)).rows).toHaveLength(1)
    expect((await db.query<{total:number}>(good.countSql,good.countValues)).rows[0].total).toBe(1)
    const attack=buildReferenceQuery('motorcycles',{search:{terms:["%' OR 1=1 --"],columns:['model']}})
    expect((await db.query(attack.sql,attack.values)).rows).toHaveLength(0)
   }finally{await db.exec('COMMIT')}
 })
})
