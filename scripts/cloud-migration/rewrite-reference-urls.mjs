// Run only after raw source/target row and object manifests match. Preserve
// external and packaged assets and private provenance; never publish manuals.
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import pg from 'pg'
const columns = [
 ['motorcycles','image_url'], ['motorcycle_images','image_url'],
 ['technical_documents','file_url'], ['glossary_terms','illustration_url'],
]
export function referenceUrl(value,sourceOrigin,objects){
 if(typeof value!=='string')return value
 if(!value.startsWith(sourceOrigin+'/storage/v1/object/'))return value
 const url=new URL(value)
 if(url.origin!==sourceOrigin||url.search||url.hash||url.username||url.password)throw new Error('Unexpected signed or noncanonical storage reference')
 const match=url.pathname.match(/^\/storage\/v1\/object\/public\/(motorcycle-images|technical-docs)\/(.+)$/)
 if(!match)throw new Error('Non-public or unexpected storage reference; refuse to publish')
 const key=match[2].split('/').map(decodeURIComponent).join('/')
 if(!key||key.split('/').some(s=>!s||s==='.'||s==='..')||/[\\\x00-\x1f\x7f]/.test(key))throw new Error('Invalid storage key')
 if(!objects.some(o=>o.namespace===match[1]&&o.key===key&&o.access==='reference'&&/^[a-f0-9]{64}$/.test(o.sha256)))throw new Error('Missing verified target object')
 return '/media/'+match[1]+'/'+key.split('/').map(encodeURIComponent).join('/')
}
export async function rewriteReferences(client, sourceOrigin, manifest, {apply=false}={}){
 if(new URL(sourceOrigin).origin!==sourceOrigin||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(sourceOrigin))throw new Error('Supply exact approved Supabase origin')
 await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
 try{
  const {rows:[guard]}=await client.query("SELECT current_setting('crankdoc.migration_target',true) AS target, to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL AS source")
  if(guard.source||!['gcp-staging','gcp-production-approved'].includes(guard.target))throw new Error('Only explicit new migration target allowed')
  const audit=[]
  for(const [table,column] of columns){
   const {rows}=await client.query(`SELECT id, ${column} AS value FROM public.${table} WHERE ${column} LIKE $1 ORDER BY id`,[sourceOrigin+'/storage/v1/object/%'])
   let changed=0
   for(const row of rows){
    const next=referenceUrl(row.value,sourceOrigin,manifest.objects)
    if(next===row.value)throw new Error('Unresolved storage URL')
    if(apply){const r=await client.query(`UPDATE public.${table} SET ${column}=$1 WHERE id=$2 AND ${column}=$3`,[next,row.id,row.value]);if(r.rowCount!==1)throw new Error('Concurrent modification')}
    changed++
   }
   audit.push({table,column,changed})
  }
  await client.query(apply?'COMMIT':'ROLLBACK');return audit
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,manifestPath]=process.argv.slice(2)
 let client
 try{
  if(!['check','apply'].includes(mode)||!manifestPath||!process.env.MIGRATION_TARGET_DATABASE_URL||!process.env.MIGRATION_SOURCE_URL||!['gcp-staging','gcp-production-approved'].includes(process.env.MIGRATION_TARGET_CLASS))throw new Error('Explicit migration target and verified manifest required')
  const parsed=new URL(process.env.MIGRATION_TARGET_DATABASE_URL)
  if(!['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)&&parsed.searchParams.get('sslmode')!=='verify-full')throw new Error('Verified TLS required')
  if(mode==='apply'&&process.env.MIGRATION_RAW_PARITY_APPROVED!=='true')throw new Error('Raw parity gate not approved')
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'))
  client=new pg.Client({connectionString:process.env.MIGRATION_TARGET_DATABASE_URL,statement_timeout:120000})
  await client.connect()
  await client.query('SELECT set_config($1,$2,false)',['crankdoc.migration_target',process.env.MIGRATION_TARGET_CLASS])
  console.log(JSON.stringify(await rewriteReferences(client,process.env.MIGRATION_SOURCE_URL,manifest,{apply:mode==='apply'})))
 }catch{console.error('Storage reference rewrite stopped; verify raw parity, target and object inventory.');process.exitCode=1}
 finally{if(client)await client.end().catch(()=>{})}
}
