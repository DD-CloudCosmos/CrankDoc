import { Connector, IpAddressTypes, AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool } from 'pg'
import { getNativeIdentity } from './firebase-admin'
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
export async function withCatalogue<T>(work:(db:Queryable)=>Promise<T>) {
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')throw new Error('Wrong workload')
  return inNativeTransaction(await pool(),'catalogue',null,work)
}
export async function withWorkspace<T>(expectedOwner:string|null,work:(db:Queryable,ownerId:string)=>Promise<T>) {
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')throw new Error('Wrong workload')
  const identity=await getNativeIdentity()
  if(!identity)throw new Error('Sign in to your private workspace')
  return inNativeTransaction(await pool(),'workspace',identity.uid,async db=>{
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
