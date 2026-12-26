import {createHash} from 'node:crypto'
import {Storage} from '@google-cloud/storage'
import {type ErasureRequest,type ReceiptProof,type Ledger,validateRequest,validateProof,validRequestId,knownErasureProject,stagingErasureProject,approvedErasureEnvironment} from './workflow'
const maxBytes=4096
const pathFor=(requestId:string)=>`requests/${requestId}.json`
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
export type LedgerObjectStore={create(path:string,bytes:Buffer):Promise<boolean>;read(path:string,expectedGeneration?:string):Promise<{bytes:Buffer;generation:string}>}
export function canonicalReceipt(project:string,request:ErasureRequest){
 validateRequest(request)
 if(!knownErasureProject(project))throw Error('Unapproved erasure ledger project')
 const bytes=Buffer.from(JSON.stringify({version:1,project,requestId:request.requestId,uid:request.uid,requestedAt:request.requestedAt}),'utf8')
 if(bytes.length>maxBytes)throw Error('Invalid receipt size')
 return bytes
}
export function parseReceipt(project:string,path:string,bytes:Buffer):ErasureRequest{
 if(!bytes.length||bytes.length>maxBytes)throw Error('Invalid receipt size')
 const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)) as {requestId:string;uid:string;requestedAt:string}
 if(!value||typeof value!=='object')throw Error('Invalid receipt')
 const request={requestId:value.requestId,uid:value.uid,requestedAt:value.requestedAt};validateRequest(request)
 if(path!==pathFor(request.requestId)||!bytes.equals(canonicalReceipt(project,request)))throw Error('Receipt is not the exact canonical project record')
 return request
}
export async function ensureReceipt(store:LedgerObjectStore,project:string,request:ErasureRequest):Promise<ReceiptProof>{
 const bytes=canonicalReceipt(project,request),path=pathFor(request.requestId)
 await store.create(path,bytes) // false means generation precondition already exists; always verify bytes
 const actual=await store.read(path)
 if(!actual.bytes.equals(bytes))throw Error('Receipt conflict')
 const proof={generation:actual.generation,sha256:hash(actual.bytes)};validateProof(proof);return proof
}
export async function verifyReceipt(store:LedgerObjectStore,project:string,request:ErasureRequest,proof:ReceiptProof){
 validateProof(proof);const bytes=canonicalReceipt(project,request),actual=await store.read(pathFor(request.requestId),proof.generation)
 if(actual.generation!==proof.generation||hash(actual.bytes)!==proof.sha256||!actual.bytes.equals(bytes))throw Error('Receipt evidence changed')
}
const preconditionFailed=(error:unknown)=>typeof error==='object'&&error!==null&&'code' in error&&Number(error.code)===412
const validPath=(path:string)=>path.startsWith('requests/')&&path.endsWith('.json')&&validRequestId(path.slice(9,-5))
/** The worker has object create/get only; no overwrite, list or delete. A
 * restore reader can use the separate list function under its own IAM identity. */
export class GcsLedgerStore implements LedgerObjectStore{
 constructor(private readonly bucket:ReturnType<Storage['bucket']>){}
 async create(path:string,bytes:Buffer){
  if(!validPath(path)||!bytes.length||bytes.length>maxBytes)throw Error('Invalid ledger object')
  try{await this.bucket.file(path).save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/json',metadata:{sha256:hash(bytes)}}});return true}
  catch(error){if(preconditionFailed(error))return false;throw Error('Ledger creation unavailable')}
 }
 async read(path:string,expectedGeneration?:string){
  if(!validPath(path)||expectedGeneration!==undefined&&!/^\d{1,24}$/.test(expectedGeneration))throw Error('Invalid receipt selection')
  const [meta]=await this.bucket.file(path).getMetadata();const generation=String(meta.generation??'')
  if(!/^\d{1,24}$/.test(generation)||expectedGeneration!==undefined&&generation!==expectedGeneration||!Number.isSafeInteger(Number(meta.size))||Number(meta.size)<1||Number(meta.size)>maxBytes||meta.contentType!=='application/json')throw Error('Receipt metadata mismatch')
  const [bytes]=await this.bucket.file(path,{generation}).download({validation:'crc32c'})
  if(bytes.length!==Number(meta.size)||meta.metadata?.sha256!==hash(bytes))throw Error('Ledger receipt integrity mismatch')
  return {bytes,generation}
 }
}
export function receiptWriterLedger(project:string,bucketName:string):Ledger{
 if(bucketName!==project+'-erasure-ledger'||(!stagingErasureProject(project)&&!approvedErasureEnvironment(project,process.env)))throw Error('Wrong ledger bucket')
 const store=new GcsLedgerStore(new Storage({projectId:project}).bucket(bucketName))
 return {ensure:request=>ensureReceipt(store,project,request),verify:(request,proof)=>verifyReceipt(store,project,request,proof)}
}

/** Deletion worker reads existing durable evidence only; no create capability. */
export function workerLedger(project:string,bucketName:string):Pick<Ledger,'verify'>{
 if(bucketName!==project+'-erasure-ledger'||(!stagingErasureProject(project)&&!approvedErasureEnvironment(project,process.env)))throw Error('Wrong ledger bucket')
 const store=new GcsLedgerStore(new Storage({projectId:project}).bucket(bucketName))
 return {verify:(request,proof)=>verifyReceipt(store,project,request,proof)}
}
