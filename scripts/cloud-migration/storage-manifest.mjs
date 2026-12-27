// Copies authorized source storage only after explicit target approval. A source
// service token and GCP ADC must be supplied securely by the operator. This
// script never prints tokens, object names, contents, URLs or private docs.
import { createClient } from '@supabase/supabase-js'
import { Storage } from '@google-cloud/storage'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const classification = new Map([
  ['motorcycle-images','reference'],
  ['technical-docs','reference'],
  ['service-manuals','private'],
])
const MAX_OBJECT_BYTES=128*1024*1024 // Current entire source is ~109 MiB. Fail closed if larger objects appear.
function validKey(key) {
  return typeof key==='string' && key.length>0 && key.length<=1024 &&
    !key.startsWith('/') && !/[\x00-\x1f\x7f\\]/.test(key) && !/(^|\/)\.\.?(\/|$)/.test(key)
}
function hashBytes(bytes) {return createHash('sha256').update(bytes).digest('hex')}
function result(namespace,key,mime,bytes) {
  if(!classification.has(namespace)||!validKey(key)||typeof mime!=='string'||!mime)throw new Error('Invalid object metadata')
  return {namespace,key,mime,bytes:bytes.length,sha256:hashBytes(bytes),access:classification.get(namespace)}
}
async function sourceClient(env) {
  const url=new URL(env.MIGRATION_SOURCE_URL)
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!env.MIGRATION_SOURCE_READ_TOKEN)throw new Error('Missing secure source storage connection')
  const client=createClient(url.origin,env.MIGRATION_SOURCE_READ_TOKEN,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  for(const [namespace,access] of classification) {
    const {data,error}=await client.storage.getBucket(namespace)
    if(error||!data||data.public!==(access==='reference'))throw new Error('Unexpected source storage access classification')
  }
  return client
}
async function sourceObjects(client) {
  const objects=[]
  for(const namespace of classification.keys()) {
    const bucket=client.storage.from(namespace)
    const directories=['']
    const seen=new Set()
    while(directories.length) {
      const prefix=directories.shift()
      if(seen.has(prefix))throw new Error('Duplicate folder')
      seen.add(prefix)
      for(let offset=0;;offset+=100) {
        const {data,error}=await bucket.list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}})
        if(error||!data)throw new Error('Cannot list source namespace')
        for(const entry of data) {
          const key=prefix?prefix+'/'+entry.name:entry.name
          if(!validKey(key))throw new Error('Invalid source object path')
          if(entry.id===null) {directories.push(key); continue}
          const size=Number(entry.metadata?.size)
          const mime=entry.metadata?.mimetype
          if(!Number.isSafeInteger(size)||size<0||size>MAX_OBJECT_BYTES||typeof mime!=='string'||!mime)throw new Error('Object requires separately reviewed streaming migration')
          objects.push({namespace,key,size,mime})
        }
        if(data.length<100)break
      }
    }
  }
  return objects
}
async function downloadSource(client,object) {
  const {data,error}=await client.storage.from(object.namespace).download(object.key)
  if(error||!data||data.size!==object.size)throw new Error('Source content changed or unavailable')
  return Buffer.from(await data.arrayBuffer())
}
async function destination(env) {
  if(!env.MIGRATION_GCP_PROJECT_ID||!/^\d+$/.test(env.MIGRATION_GCP_PROJECT_NUMBER??'')||!env.MIGRATION_REFERENCE_BUCKET||!env.MIGRATION_PRIVATE_BUCKET||env.MIGRATION_REFERENCE_BUCKET===env.MIGRATION_PRIVATE_BUCKET)throw new Error('Explicit isolated target buckets required')
  const storage=new Storage({projectId:env.MIGRATION_GCP_PROJECT_ID})
  const buckets={reference:storage.bucket(env.MIGRATION_REFERENCE_BUCKET),private:storage.bucket(env.MIGRATION_PRIVATE_BUCKET)}
  for(const bucket of Object.values(buckets)) {
    const [metadata]=await bucket.getMetadata()
    const iam=metadata.iamConfiguration
    if(String(metadata.projectNumber)!==env.MIGRATION_GCP_PROJECT_NUMBER||metadata.location?.toLowerCase()!=='europe-west1'||iam?.publicAccessPrevention!=='enforced'||iam.uniformBucketLevelAccess?.enabled!==true)throw new Error('Target bucket does not match approved private Belgium configuration')
  }
  return buckets
}
async function readTarget(file,namespace,key) {
  const [metadata]=await file.getMetadata()
  const size=Number(metadata.size)
  if(!Number.isSafeInteger(size)||size<0||size>MAX_OBJECT_BYTES)throw new Error('Target object requires streaming review')
  const [bytes]=await file.download({validation:'crc32c'})
  if(bytes.length!==size)throw new Error('Target integrity mismatch')
  return result(namespace,key,metadata.contentType,bytes)
}
async function targetObjects(buckets) {
  const records=[]
  for(const [access,bucket] of Object.entries(buckets)){
    const [files]=await bucket.getFiles({autoPaginate:true})
    for(const file of files) {
      const slash=file.name.indexOf('/')
      const namespace=file.name.slice(0,slash)
      const key=file.name.slice(slash+1)
      if(slash<1||classification.get(namespace)!==access||!validKey(key))throw new Error('Unexpected target object path/classification')
      records.push(await readTarget(file,namespace,key))
    }
  }
  return records
}
export async function collectStorageManifest(mode,env=process.env) {
  if(mode==='target')return {objects:await targetObjects(await destination(env))}
  if(mode!=='source'&&mode!=='copy')throw new Error('Invalid storage mode')
  if(mode==='copy'&&env.MIGRATION_COPY_APPROVED!=='true')throw new Error('Explicit copy approval flag required')
  const source=await sourceClient(env)
  // Verify destination privacy and project before retrieving any private bytes.
  const target=mode==='copy'?await destination(env):null
  const records=[]
  for(const object of await sourceObjects(source)) {
    const bytes=await downloadSource(source,object)
    const record=result(object.namespace,object.key,object.mime,bytes)
    if(target) {
      const file=target[record.access].file(record.namespace+'/'+record.key)
      const [exists]=await file.exists()
      if(!exists) {
        // Never overwrite. A concurrent insert fails its explicit precondition.
        await file.save(bytes,{resumable:true,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:record.mime,cacheControl:record.access==='private'?'private, no-store':'public, max-age=3600'}})
      }
      const verified=await readTarget(file,record.namespace,record.key)
      if(verified.bytes!==record.bytes||verified.sha256!==record.sha256||verified.mime!==record.mime)throw new Error('Existing target object differs; do not overwrite automatically')
    }
    records.push(record)
  }
  return {objects:records}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,out]=process.argv.slice(2)
  if(!['source','target','copy'].includes(mode)||!out){console.error('Usage: storage-manifest.mjs source|target|copy MANIFEST.json');process.exitCode=2}
  else try {
    const manifest=await collectStorageManifest(mode)
    await writeFile(out,JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'})
    console.log('Verified '+manifest.objects.length+' object digests.')
  }catch{console.error('Storage migration stopped. Inspect approved secure source/target configuration and permissions; private objects were not logged.');process.exitCode=1}
}
