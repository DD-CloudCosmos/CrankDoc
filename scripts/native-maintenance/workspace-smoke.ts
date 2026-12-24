import { Connector,IpAddressTypes,AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool } from 'pg'
import { readFile } from 'node:fs/promises'
// Staging-only test job explicitly runs as the existing web workload, not
// maintenance or postgres. Never pass an actual rider's UID into this script.
export async function runWorkspaceSmoke(env:NodeJS.ProcessEnv=process.env){
 const project=env.CRANKDOC_GCP_PROJECT_ID,user=env.CRANKDOC_CLOUD_SQL_IAM_USER,instance=env.CRANKDOC_CLOUD_SQL_INSTANCE
 if(env.CRANKDOC_WORKSPACE_SMOKE_ENABLED!=='true'||!project||!project.includes('staging')||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||user!=='crankdoc-web@'+project+'.iam'||instance!==project+':europe-west1:crankdoc-postgres'||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc')throw Error('Explicit staging web workload required')
 const sql=await readFile(new URL('../cloud-migration/sql/04-hosted-workspace-rollback-smoke.sql',import.meta.url),'utf8')
 const connector=new Connector()
 try{
  const options=await connector.getOptions({instanceConnectionName:instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
  const pool=new Pool({...options,database:'crankdoc',user,max:1,connectionTimeoutMillis:10000})
  const client=await pool.connect();let discard=false
  try{
   const {rows:[r]}=await client.query<{ok:boolean}>("SELECT (session_user=$1 AND current_database()='crankdoc' AND pg_has_role(session_user,'crankdoc_workspace','SET') AND NOT pg_has_role(session_user,'crankdoc_maintenance','MEMBER')) AS ok",[user])
   if(!r?.ok)throw Error('Unexpected test identity or access')
   await client.query(sql)
   return {workspaceSmoke:'passed',syntheticOwners:2,tests:['create','read','revision save','stale revision denial','cross-owner read/write denial','forged owner denial','rollback'],persistentFixtures:0}
  }catch(e){try{await client.query('ROLLBACK')}catch{discard=true};throw e}
  finally{client.release(discard);await pool.end()}
 }finally{connector.close()}
}
