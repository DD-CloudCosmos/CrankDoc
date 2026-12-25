import { Connector,IpAddressTypes,AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool,type PoolClient } from 'pg'
import {verifyUidLocks} from './uid-lock-smoke'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
// Staging-only test job explicitly runs as the existing web workload, not
// maintenance or postgres. Never pass an actual rider's UID into this script.
export async function runWorkspaceSmoke(env:NodeJS.ProcessEnv=process.env){
 const project=env.CRANKDOC_GCP_PROJECT_ID,user=env.CRANKDOC_CLOUD_SQL_IAM_USER,instance=env.CRANKDOC_CLOUD_SQL_INSTANCE
 if(env.CRANKDOC_WORKSPACE_SMOKE_ENABLED!=='true'||!project||!project.includes('staging')||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||user!=='crankdoc-web@'+project+'.iam'||instance!==project+':europe-west1:crankdoc-postgres'||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc')throw Error('Explicit staging web workload required')
 const sql=await readFile(resolve(process.cwd(),'scripts/cloud-migration/sql/04-hosted-workspace-rollback-smoke.sql'),'utf8')
 let phase='connect'
 const connector=new Connector()
 try{
  const options=await connector.getOptions({instanceConnectionName:instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
  const pool=new Pool({...options,database:'crankdoc',user,max:2,connectionTimeoutMillis:10000})
  const client=await pool.connect();let discard=false;let second:PoolClient|undefined
  try{
   phase='role-guard'
   const {rows:[r]}=await client.query<{ok:boolean}>("SELECT (session_user=$1 AND current_database()='crankdoc' AND pg_has_role(session_user,'crankdoc_workspace','SET') AND NOT pg_has_role(session_user,'crankdoc_maintenance','MEMBER')) AS ok",[user])
   if(!r?.ok)throw Error('Unexpected test identity or access')
   phase='rollback-check'
   await client.query(sql)
   phase='uid-lock-check'
   second=await pool.connect()
   const {rows:[r2]}=await second.query<{ok:boolean}>("SELECT (session_user=$1 AND current_database()='crankdoc' AND pg_has_role(session_user,'crankdoc_workspace','SET') AND NOT pg_has_role(session_user,'crankdoc_maintenance','MEMBER')) AS ok",[user])
   if(!r2?.ok)throw Error('Unexpected test identity or access')
   const uidLocks=await verifyUidLocks(client,second)
   return {workspaceSmoke:'passed',syntheticOwners:2,tests:['create','read','revision save','stale revision denial','cross-owner read/write denial','forged owner denial','rollback'],persistentFixtures:0,uidLocks}
  }catch(e){try{await client.query('ROLLBACK')}catch{discard=true};throw e}
  finally{second?.release(true);client.release(discard);await pool.end()}
 }catch(e){
  const code=e&&typeof e==='object'&&'code' in e&&typeof e.code==='string'&&/^[A-Z0-9]{5}$/.test(e.code)?e.code:'unknown'
  const safeMessages=['Unexpected test identity or access','Not a staging workspace target','Fixture owner unexpectedly exists','Owner A mapping failed','No valid staging guide fixture','Initial write/read failed','Revision save failed','Stale revision incorrectly accepted','Fixture B unexpectedly exists','Owner B mapping failed','Cross-owner visibility','Cross-owner write accepted','Forged owner accepted','Returning owner could not read saved revision','Fixture owner A remained after rollback','Fixture owner B remained after rollback']
  const check=e instanceof Error&&safeMessages.includes(e.message)?e.message:undefined
  console.error(JSON.stringify({workspaceSmoke:'failed',phase,code,check}))
  throw e
 }finally{connector.close()}
}
