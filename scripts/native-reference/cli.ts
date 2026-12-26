import { Connector,IpAddressTypes,AuthTypes } from '@google-cloud/cloud-sql-connector'
import { Pool } from 'pg'
import { checkAndApply,inspectRow,tables,validatePatchManifest,assetKeys,type RefTable } from './patch'
import { readApprovedObject,checkAssets,copyApprovedAsset } from './storage'

async function main(){
 const [command='verify',...args]=process.argv.slice(2);const o:Record<string,string>={}
 for(let i=0;i<args.length;i+=2){if(!/^--[a-z-]+$/.test(args[i])||args[i+1]===undefined||Object.hasOwn(o,args[i].slice(2)))throw Error('Invalid command options');o[args[i].slice(2)]=args[i+1]}
 const allowed:Record<string,string[]>={verify:[],inspect:['table','id'],patch:['object','generation','sha','apply','approved-content'],asset:['object','generation','sha','destination','apply','approved-content']}
 if(!Object.hasOwn(allowed,command)||Object.keys(o).some(k=>!allowed[command].includes(k)))throw Error('Unknown reference operation')
 const apply=o.apply==='yes'
 if(o.apply!==undefined&&!apply||apply&&o['approved-content']!=='yes')throw Error('Explicit reviewed content approval required for writes')
 const project=process.env.CRANKDOC_GCP_PROJECT_ID,environment=process.env.CRANKDOC_REFERENCE_OPERATOR_ENVIRONMENT,user=process.env.CRANKDOC_CLOUD_SQL_IAM_USER,instance=process.env.CRANKDOC_CLOUD_SQL_INSTANCE
 if(process.env.CRANKDOC_REFERENCE_OPERATOR_ENABLED!=='true'||!project||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||!['staging','production-approved'].includes(environment??'')||(environment==='staging'&&!project.includes('staging'))||user!=='crankdoc-reference@'+project+'.iam'||instance!==project+':europe-west1:crankdoc-postgres'||process.env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc'||process.env.CRANKDOC_CONTENT_INPUT_BUCKET!==project+'-content-input'||process.env.CRANKDOC_REFERENCE_BUCKET!==project+'-reference')throw Error('Exact isolated reference operator configuration required')
 const config={project,inputBucket:project+'-content-input',referenceBucket:project+'-reference'}
 if(command==='asset'){const object=await readApprovedObject(config,o.object??'',o.generation??'',o.sha??'',64*1024*1024);console.log(JSON.stringify(await copyApprovedAsset(config,object,o.destination??'',apply)));return}
 const patches=command==='patch'?validatePatchManifest(JSON.parse((await readApprovedObject(config,o.object??'',o.generation??'',o.sha??'',1024*1024)).bytes.toString('utf8'))):null
 if(patches)await checkAssets(config,assetKeys(patches))
 const connector=new Connector()
 try{
  const options=await connector.getOptions({instanceConnectionName:instance,ipType:IpAddressTypes.PRIVATE,authType:AuthTypes.IAM})
  const pool=new Pool({...options,database:'crankdoc',user,max:1,connectionTimeoutMillis:10000})
  const db=await pool.connect();let discard=false,started=false
  try{
   await db.query(apply?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');started=true
   await db.query('SET LOCAL ROLE crankdoc_reference_operator')
   await db.query("SET LOCAL statement_timeout='60s'")
   await db.query("SET LOCAL TIME ZONE 'UTC'")
   await db.query("SET LOCAL DateStyle TO 'ISO,YMD'")
   await db.query('SET LOCAL extra_float_digits=3')
   const {rows:[r]}=await db.query<{ok:boolean}>("SELECT (session_user=$1 AND current_database()='crankdoc' AND current_user='crankdoc_reference_operator' AND to_regnamespace('auth') IS NULL AND to_regnamespace('storage') IS NULL) AS ok",[user])
   if(!r?.ok)throw Error('Wrong native role or target')
   let result:unknown
   if(command==='inspect')result={table:o.table,id:o.id,sha256:await inspectRow(db,o.table as RefTable,o.id??'')}
   else if(patches)result=await checkAndApply(db,patches,apply)
   else {const counts:Record<string,number>={};for(const table of tables)counts[table]=Number((await db.query<{n:string}>('SELECT count(*)::text AS n FROM public."'+table+'"')).rows[0].n);result={counts}}
   await db.query('COMMIT');started=false
   console.log(JSON.stringify(result))
  }catch(e){if(started){try{await db.query('ROLLBACK')}catch{discard=true}}else discard=true;throw e}
  finally{db.release(discard);await pool.end()}
 }finally{connector.close()}
}
main().catch(()=>{console.error('Reference operation failed; verify reviewed manifest, source version, target and access. No private contents or credentials logged.');process.exitCode=1})
