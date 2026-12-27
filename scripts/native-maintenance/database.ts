import { Connector,IpAddressTypes,AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool,type PoolClient } from 'pg'

export type Db=Pick<PoolClient,'query'>
export type MaintenanceScope='read'|'ingest'
export function assertNativeConfig(env:NodeJS.ProcessEnv=process.env) {
  const project=env.CRANKDOC_GCP_PROJECT_ID
  const environment=env.CRANKDOC_MAINTENANCE_ENVIRONMENT
  if(env.CRANKDOC_MAINTENANCE_ENABLED!=='true'||!project||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||!['staging','production-approved'].includes(environment??'')||(environment==='staging'&&!project.includes('staging')))throw Error('Explicit isolated maintenance target required')
  const instance=env.CRANKDOC_CLOUD_SQL_INSTANCE
  if(instance!==project+':europe-west1:crankdoc-postgres'||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc'||env.CRANKDOC_CLOUD_SQL_IAM_USER!=='crankdoc-maintenance@'+project+'.iam'||env.CRANKDOC_PRIVATE_MANUAL_BUCKET!==project+'-private-manuals')throw Error('Exact dedicated Cloud SQL/GCS maintenance configuration required')
  return {project,instance,user:env.CRANKDOC_CLOUD_SQL_IAM_USER,bucket:env.CRANKDOC_PRIVATE_MANUAL_BUCKET}
}
export async function connectMaintenance() {
  const config=assertNativeConfig()
  const connector=new Connector()
  try{
    const options=await connector.getOptions({instanceConnectionName:config.instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
    const pool=new Pool({...options,database:'crankdoc',user:config.user,max:1,connectionTimeoutMillis:10000,idleTimeoutMillis:1000})
    async function transaction<T>(scope:MaintenanceScope,work:(db:Db)=>Promise<T>){
      if(scope!=='read'&&scope!=='ingest')throw Error('Invalid maintenance scope')
      const client=await pool.connect();let started=false,discard=false
      try{
        await client.query(scope==='read'?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN')
        started=true
        await client.query('SET LOCAL ROLE crankdoc_maintenance')
        await client.query("SET LOCAL search_path=public,extensions,pg_catalog")
        await client.query("SET LOCAL statement_timeout='60s'")
        const identity=(await client.query<{native:boolean}>("SELECT current_database()='crankdoc' AND current_user='crankdoc_maintenance' AND session_user=$1 AND to_regnamespace('auth') IS NULL AND to_regnamespace('storage') IS NULL AS native",[config.user])).rows[0]
        if(!identity?.native)throw Error('Wrong native role or target')
        const result=await work(client)
        await client.query('COMMIT');started=false
        return result
      }catch(e){if(started){try{await client.query('ROLLBACK')}catch{discard=true}}else discard=true;throw e}
      finally{client.release(discard)}
    }
    return {config,transaction,close:async()=>{await pool.end();connector.close()}}
  }catch(e){connector.close();throw e}
}
