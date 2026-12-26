import { Connector, IpAddressTypes, AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool } from 'pg'
import { getNativeIdentity,getFreshNativeTokenIdentity } from './firebase-admin'
import { getErasureRecoveryConfig } from './erasure-intake-config'
import {getErasureCompletionConfig,verifyCompletionCode} from './erasure-completion'
import type { VerifiedIdentity } from './session-security'
import { inNativeTransaction } from './sql-transaction'

let poolPromise:Promise<Pool>|undefined
// The app and private admin run as separate service identities. ADC and
// automatic IAM database authentication avoid DB password/key distribution.
async function pool() {
  if(process.env.CRANKDOC_GCP_DATABASE_ENABLED!=='true')throw new Error('Native database disabled')
  const instance=process.env.CRANKDOC_CLOUD_SQL_INSTANCE
  const database=process.env.CRANKDOC_CLOUD_SQL_DATABASE
  const user=process.env.CRANKDOC_CLOUD_SQL_IAM_USER
  const project=process.env.CRANKDOC_GCP_PROJECT_ID
  if(!project||!instance?.startsWith(project+':')||!database||!user)throw new Error('Native database configuration incomplete')
  if(!poolPromise){
    poolPromise=(async()=>{
      const connector=new Connector()
      try {
        const options=await connector.getOptions({instanceConnectionName:instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
        const result=new Pool({...options,user,database,max:5,idleTimeoutMillis:30000,connectionTimeoutMillis:10000})
        result.on('error',()=>{ /* no credential or SQL contents in logs */ })
        return result
      } catch(error){connector.close();throw error}
    })()
    poolPromise.catch(()=>{poolPromise=undefined})
  }
  return poolPromise
}
type Queryable=Pick<import('pg').PoolClient,'query'>
// The forced RLS policy exposes only this transaction's identity marker. A
// missing foundation migration, query error, or ambiguous result fails closed.
async function assertIdentityActive(db:Queryable){
  const {rows}=await db.query<{suppressed:boolean}>("SELECT EXISTS(SELECT 1 FROM public.account_erasure_requests WHERE identity_uid=nullif(current_setting('crankdoc.identity_uid',true),'')) AS suppressed")
  if(rows.length!==1||rows[0].suppressed!==false)throw new Error('Account access unavailable')
}
/** Called only after Firebase ID token verification. Hold the UID lock through
 * the cookie-issuance decision; a failed DB commit does not return the cookie. */
export async function withNativeSessionAdmission<T>(identity:VerifiedIdentity,issue:()=>Promise<T>):Promise<T>{
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')throw new Error('Wrong workload')
  return inNativeTransaction(await pool(),'workspace',identity.uid,async db=>{
    await assertIdentityActive(db)
    return issue()
  })
}
/** Feature-gated owner intake. Runtime role membership remains ungranted in
 * the source-only candidate.
 * Reverify the recent cookie here; request callers never supply a target UID. */
export async function withNativeErasureRequest<T>(work:(db:Queryable,uid:string)=>Promise<T>):Promise<T|null>{
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public'||process.env.CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED!=='true')throw new Error('Erasure intake unavailable')
  const identity=await getNativeIdentity(true)
  if(!identity)return null
  return inNativeTransaction(await pool(),'erasureRequest',identity.uid,db=>work(db,identity.uid))
}

/** Status uses a separate SELECT-only role and read-only transaction. A still
 * verified (not necessarily recent) cookie may recover its existing reference;
 * it cannot create a suppression marker or choose a target. */
export async function withNativeErasureStatus<T>(work:(db:Queryable,uid:string)=>Promise<T>):Promise<T|null>{
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public'||process.env.CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED!=='true')throw new Error('Erasure status unavailable')
  const identity=await getNativeIdentity()
  if(!identity)return null
  return inNativeTransaction(await pool(),'erasureStatus',identity.uid,db=>work(db,identity.uid))
}

/** Fresh provider proof can recover only its existing receipt without issuing
 * a session or acquiring the separate marker-insert role. */
export async function withNativeErasureStatusByIdToken<T>(token:unknown,work:(db:Queryable,uid:string)=>Promise<T>):Promise<T|null>{
 if(!getErasureRecoveryConfig())throw Error('Erasure recovery unavailable')
 const identity=await getFreshNativeTokenIdentity(token)
 if(!identity)return null
 return inNativeTransaction(await pool(),'erasureStatus',identity.uid,db=>work(db,identity.uid))
}

/** Accepts only a valid server-issued completion proof; no cookie, provider
 * lookup, UID or workspace path. Role sees one request phase only. */
export async function readNativeErasureCompletion(code:unknown):Promise<'pending'|'complete'|null>{
 const config=getErasureCompletionConfig()
 if(!config)return null
 const id=verifyCompletionCode(config,code)
 if(!id)return null
 return inNativeTransaction(await pool(),'erasureCompletion',id,async db=>{
  const {rows}=await db.query<{phase:number}>('SELECT phase FROM public.account_erasure_progress WHERE request_id=$1',[id])
  if(rows.length!==1)return null
  const phase=rows[0].phase
  if(phase===5)return 'complete'
  if(Number.isInteger(phase)&&phase>=1&&phase<=4)return 'pending'
  return null
 })
}

export async function withCatalogue<T>(work:(db:Queryable)=>Promise<T>) {
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')throw new Error('Wrong workload')
  return inNativeTransaction(await pool(),'catalogue',null,work)
}
export async function withWorkspace<T>(expectedOwner:string|null,work:(db:Queryable,ownerId:string)=>Promise<T>) {
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')throw new Error('Wrong workload')
  const identity=await getNativeIdentity()
  if(!identity)throw new Error('Sign in to your private workspace')
  return inNativeTransaction(await pool(),'workspace',identity.uid,async db=>{
    await assertIdentityActive(db)
    // Only the verified Firebase UID, not email nor client owner, is used to
    // create/read its internal owner mapping. Concurrent first login is atomic.
    await db.query('INSERT INTO public.app_users(identity_uid) VALUES($1) ON CONFLICT(identity_uid) DO NOTHING',[identity.uid])
    const {rows}=await db.query<{id:string}>('SELECT public.crankdoc_current_owner() AS id')
    const owner=rows[0]?.id
    if(!owner||expectedOwner!==null&&owner!==expectedOwner)throw new Error('Workspace owner changed')
    return work(db,owner)
  })
}
/** Only call after server-side admin authorization, on the separate private admin
 * Cloud Run service protected by IAM/IAP. Never put this in public route code. */
export async function withPrivateAdminRead<T>(work:(db:Queryable)=>Promise<T>) {
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='private-admin')throw new Error('Admin workload unavailable')
  return inNativeTransaction(await pool(),'adminRead',null,work)
}
