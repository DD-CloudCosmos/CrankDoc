import {Connector,IpAddressTypes,AuthTypes} from '@google-cloud/cloud-sql-connector'
import {Client} from 'pg'
import type {ErasureConfig} from './config'
import type {ReceiptRepository,ReceiptState} from './receipt-intake'
import {type ErasureRepository,type ErasureState,type ErasureRequest,type ReceiptProof,type BlockedIdentity,validRequestId,validateRequest} from './workflow'

type Db=Pick<Client,'query'>
// All role names below are constant from the staging-only configuration guard.
async function tx<T>(client:Db,config:ErasureConfig,work:()=>Promise<T>):Promise<T>{
 await client.query('BEGIN ISOLATION LEVEL READ COMMITTED')
 try{
  const roleSql={crankdoc_erasure_worker:'SET LOCAL ROLE crankdoc_erasure_worker',crankdoc_erasure_restore:'SET LOCAL ROLE crankdoc_erasure_restore',crankdoc_erasure_restore_cleanup:'SET LOCAL ROLE crankdoc_erasure_restore_cleanup',crankdoc_erasure_receipt_writer:'SET LOCAL ROLE crankdoc_erasure_receipt_writer'}[config.role]
  if(!roleSql)throw Error('Wrong private role')
  await client.query(roleSql)
  await client.query("SET LOCAL statement_timeout='15s'")
  await client.query("SET LOCAL lock_timeout='3s'")
  await client.query("SET LOCAL idle_in_transaction_session_timeout='15s'")
  const {rows}=await client.query<{ok:boolean}>("SELECT (session_user=$1 AND current_database()='crankdoc' AND current_user=$2 AND to_regnamespace('auth') IS NULL AND to_regnamespace('storage') IS NULL) AS ok",[config.user,config.role])
  if(rows.length!==1||rows[0].ok!==true)throw Error('Wrong isolated role or database')
  const result=await work();await client.query('COMMIT');return result
 }catch(error){await client.query('ROLLBACK');throw error}
}
const lockUid=(db:Db,uid:string)=>db.query('SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))',[uid])
const timeIso=(value:Date|string)=>new Date(value).toISOString()
async function scopedState(db:Db,requestId:string):Promise<ErasureState>{
 const {rows}=await db.query<{request_id:string;identity_uid:string;requested_at:Date|string;phase:number|null;receipt_generation:string|null;receipt_sha256:string|null;provider_absent:boolean|null;provider_created_at:Date|string|null}>(`SELECT q.request_id,q.identity_uid,q.requested_at,p.phase,p.receipt_generation,p.receipt_sha256,p.provider_absent,p.provider_created_at FROM public.account_erasure_requests q LEFT JOIN public.account_erasure_progress p USING(request_id) WHERE q.request_id=$1`,[requestId])
 if(rows.length!==1||rows[0].request_id!==requestId)throw Error('Queued request unavailable')
 const r=rows[0]
 return {requestId:r.request_id,uid:r.identity_uid,requestedAt:timeIso(r.requested_at),phase:r.phase??0,receipt:r.receipt_generation&&r.receipt_sha256?{generation:r.receipt_generation,sha256:r.receipt_sha256}:null,identity:r.provider_absent===true?{status:'absent'}:r.provider_absent===false&&r.provider_created_at?{status:'disabled',createdAt:timeIso(r.provider_created_at)}:null}
}
export class ScopedErasureRepository implements ErasureRepository{
 constructor(private readonly db:Db,private readonly config:ErasureConfig,private readonly requestId:string){if(config.role!=='crankdoc_erasure_worker'||!validRequestId(requestId))throw Error('Invalid worker scope')}
 private run<T>(work:(state:ErasureState)=>Promise<T>){return tx(this.db,this.config,async()=>{
  await this.db.query("SELECT set_config('crankdoc.erasure_request_id',$1,true)",[this.requestId])
  const initial=await scopedState(this.db,this.requestId);validateRequest(initial)
  await lockUid(this.db,initial.uid)
  const state=await scopedState(this.db,this.requestId)
  if(state.uid!==initial.uid||state.requestedAt!==initial.requestedAt)throw Error('Request owner changed')
  return work(state)
 })}
 load(){return this.run(async state=>state)}
 private async update(sql:string,params:unknown[]){const result=await this.db.query(sql,params);if(result.rowCount!==1)throw Error('Erasure stage changed')}
 recordIdentityBlocked(identity:BlockedIdentity){return this.run(async state=>{
  if(state.phase!==1)throw Error('Wrong identity stage')
  await this.update('UPDATE public.account_erasure_progress SET phase=2,provider_absent=$2,provider_created_at=$3 WHERE request_id=$1 AND phase=1',[this.requestId,identity.status==='absent',identity.status==='disabled'?identity.createdAt:null])
 })}
 eraseWorkspace(){return this.run(async state=>{
  if(state.phase!==2)throw Error('Wrong workspace stage')
  await this.db.query('DELETE FROM public.app_users WHERE identity_uid=$1',[state.uid])
  await this.assertAbsentInTransaction(state.uid)
  await this.update('UPDATE public.account_erasure_progress SET phase=3 WHERE request_id=$1 AND phase=2',[this.requestId])
 })}
 private async assertAbsentInTransaction(uid:string){const {rows}=await this.db.query<{absent:boolean}>('SELECT NOT EXISTS(SELECT 1 FROM public.app_users WHERE identity_uid=$1) AS absent',[uid]);if(rows.length!==1||rows[0].absent!==true)throw Error('Workspace absence unverified')}
 assertWorkspaceAbsent(){return this.run(async state=>{if(state.phase<3)throw Error('Workspace erasure incomplete');await this.assertAbsentInTransaction(state.uid)})}
 recordIdentityDelete(){return this.run(async state=>{if(state.phase!==3)throw Error('Wrong deletion stage');await this.assertAbsentInTransaction(state.uid);await this.update('UPDATE public.account_erasure_progress SET phase=4 WHERE request_id=$1 AND phase=3',[this.requestId])})}
 recordVerifiedAbsent(){return this.run(async state=>{if(state.phase!==4)throw Error('Wrong verification stage');await this.assertAbsentInTransaction(state.uid);await this.update('UPDATE public.account_erasure_progress SET phase=5 WHERE request_id=$1 AND phase=4',[this.requestId])})}
}
/** Receipt-only adapter. No SELECT of provider state or owner content, and
 * UPDATE can transition only phase0->1 under its independent forced RLS. */
export class ScopedReceiptRepository implements ReceiptRepository{
 constructor(private readonly db:Db,private readonly config:ErasureConfig,private readonly requestId:string){if(config.role!=='crankdoc_erasure_receipt_writer'||!validRequestId(requestId))throw Error('Invalid receipt scope')}
 private async state():Promise<ReceiptState>{
  const {rows}=await this.db.query<{request_id:string;identity_uid:string;requested_at:Date|string;phase:number|null;receipt_generation:string|null;receipt_sha256:string|null}>('SELECT q.request_id,q.identity_uid,q.requested_at,p.phase,p.receipt_generation,p.receipt_sha256 FROM public.account_erasure_requests q LEFT JOIN public.account_erasure_progress p USING(request_id) WHERE q.request_id=$1',[this.requestId])
  if(rows.length!==1||rows[0].request_id!==this.requestId)throw Error('Queued receipt unavailable')
  const r=rows[0];return {requestId:r.request_id,uid:r.identity_uid,requestedAt:timeIso(r.requested_at),phase:r.phase??0,receipt:r.receipt_generation&&r.receipt_sha256?{generation:r.receipt_generation,sha256:r.receipt_sha256}:null}
 }
 private run<T>(work:(state:ReceiptState)=>Promise<T>){return tx(this.db,this.config,async()=>{
  await this.db.query("SELECT set_config('crankdoc.erasure_request_id',$1,true)",[this.requestId])
  const initial=await this.state();validateRequest(initial);await lockUid(this.db,initial.uid)
  const state=await this.state();if(state.uid!==initial.uid||state.requestedAt!==initial.requestedAt)throw Error('Receipt identity changed')
  return work(state)
 })}
 load(){return this.run(async state=>state)}
 record(proof:ReceiptProof){return this.run(async state=>{
  if(state.phase!==0)throw Error('Wrong receipt stage')
  await this.db.query('INSERT INTO public.account_erasure_progress(request_id) VALUES($1) ON CONFLICT(request_id) DO NOTHING',[this.requestId])
  const result=await this.db.query('UPDATE public.account_erasure_progress SET phase=1,receipt_generation=$2,receipt_sha256=$3 WHERE request_id=$1 AND phase=0',[this.requestId,proof.generation,proof.sha256]);if(result.rowCount!==1)throw Error('Receipt stage changed')
 })}
}
/** Dedicated client, never returned to a pool. Session lock serializes worker
 * attempts for this opaque request across short DB transactions/external calls.
 * Request lock namespace differs from the public transaction UID namespace. */
export async function withErasureClient<T>(config:ErasureConfig,work:(client:Client)=>Promise<T>){
 const connector=new Connector()
 try{
  const options=await connector.getOptions({instanceConnectionName:config.instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
  const client=new Client({...options,user:config.user,database:config.database,connectionTimeoutMillis:10000})
  try{await client.connect();return await work(client)}finally{await client.end()}
 }finally{connector.close()}
}
export async function withExclusiveRequest<T>(client:Db,requestId:string,work:()=>Promise<T>){
 if(!validRequestId(requestId))throw Error('Invalid request ID')
 const {rows}=await client.query<{locked:boolean}>('SELECT pg_catalog.pg_try_advisory_lock(pg_catalog.hashtextextended($1,20261226::bigint)) AS locked',[requestId])
 if(rows.length!==1||rows[0].locked!==true)throw Error('Request already processing')
 try{return await work()}finally{await client.query('SELECT pg_catalog.pg_advisory_unlock(pg_catalog.hashtextextended($1,20261226::bigint))',[requestId])}
}
/** Restore-only operation. No phase/owner writes. Conflicting markers cause
 * rollback and require operator review; never overwrite a recovered record. */
export async function restoreMarker(db:Db,config:ErasureConfig,request:ErasureRequest){
 if(config.role!=='crankdoc_erasure_restore')throw Error('Wrong restore role');validateRequest(request)
 return tx(db,config,async()=>{
  await db.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[request.uid]);await lockUid(db,request.uid)
  await db.query('INSERT INTO public.account_erasure_requests(request_id,identity_uid,requested_at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[request.requestId,request.uid,request.requestedAt])
  const {rows}=await db.query<{request_id:string;identity_uid:string;requested_at:Date|string}>('SELECT request_id,identity_uid,requested_at FROM public.account_erasure_requests WHERE identity_uid=$1',[request.uid])
  if(rows.length!==1||rows[0].request_id!==request.requestId||rows[0].identity_uid!==request.uid||timeIso(rows[0].requested_at)!==request.requestedAt)throw Error('Restore suppression marker conflict')
 })
}

/** Separate isolated-clone-only role. It can neither insert markers nor
 * advance deletion progress nor read Firebase. It may delete a restored
 * owner only when the exact immutable replayed marker matches. */
export async function restoreCleanupMarker(db:Db,config:ErasureConfig,request:ErasureRequest,apply=false){
 if(config.role!=='crankdoc_erasure_restore_cleanup')throw Error('Wrong restore cleanup role')
 validateRequest(request)
 return tx(db,config,async()=>{
  await db.query("SELECT set_config('crankdoc.erasure_request_id',$1,true)",[request.requestId])
  await db.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[request.uid])
  await lockUid(db,request.uid)
  const {rows}=await db.query<{request_id:string;identity_uid:string;requested_at:Date|string}>('SELECT request_id,identity_uid,requested_at FROM public.account_erasure_requests WHERE request_id=$1 AND identity_uid=$2',[request.requestId,request.uid])
  if(rows.length!==1||rows[0].request_id!==request.requestId||rows[0].identity_uid!==request.uid||timeIso(rows[0].requested_at)!==request.requestedAt)throw Error('Restore cleanup marker mismatch')
  if(!apply)return
  await db.query('DELETE FROM public.app_users WHERE identity_uid=$1',[request.uid])
  const absence=await db.query<{absent:boolean}>('SELECT NOT EXISTS(SELECT 1 FROM public.app_users WHERE identity_uid=$1) AS absent',[request.uid])
  if(absence.rows.length!==1||absence.rows[0].absent!==true)throw Error('Restored workspace removal unverified')
 })
}
