import {createHash} from 'node:crypto'
import {Storage} from '@google-cloud/storage'
import {GcsLedgerStore,parseReceipt} from './ledger'
import {type ErasureRequest,type ReceiptProof,validateRequest,validateProof,stagingErasureProject,approvedErasureEnvironment} from './workflow'
const maxReceipts=10000
/** Freeze intake/worker and traffic BEFORE listing; validate the entire bounded
 * set before any marker writes. No deletion, provider mutation or reopening. */
export async function replaySuppression(receipts:AsyncIterable<ErasureRequest>,suppress:(request:ErasureRequest)=>Promise<void>){
 const byId=new Map<string,ErasureRequest>(),uids=new Set<string>()
 for await(const request of receipts){
  validateRequest(request)
  if(byId.has(request.requestId)||uids.has(request.uid)||byId.size>=maxReceipts)throw Error('Conflicting or oversized restore ledger')
  byId.set(request.requestId,request);uids.add(request.uid)
 }
 for(const request of byId.values())await suppress(request)
 return {markersVerified:byId.size}
}
export type RestoreEvidence={request:ErasureRequest;proof:ReceiptProof}
export type RestoreManifest={count:number;sha256:string}
export async function* readRestoreEvidence(project:string,bucketName:string):AsyncGenerator<RestoreEvidence>{
 if((!stagingErasureProject(project)&&!approvedErasureEnvironment(project,process.env))||bucketName!==project+'-erasure-ledger')throw Error('Wrong restore ledger')
 const bucket=new Storage({projectId:project}).bucket(bucketName),store=new GcsLedgerStore(bucket)
 for await(const file of bucket.getFilesStream({prefix:'requests/'})){
  const generation=String(file.metadata.generation??'')
  if(!/^\d{1,24}$/.test(generation))throw Error('Missing listed receipt generation')
  const object=await store.read(file.name,generation)
  yield {request:parseReceipt(project,file.name,object.bytes),proof:{generation:object.generation,sha256:createHash('sha256').update(object.bytes).digest('hex')}}
 }
}

export async function* readRestoreLedger(project:string,bucketName:string):AsyncGenerator<ErasureRequest>{
 for await(const evidence of readRestoreEvidence(project,bucketName))yield evidence.request
}
/** The operator must obtain the expected count and digest independently from
 * a frozen, reconciled receipt inventory, not from this cleanup's listing.
 * The generation and byte digest bind each receipt; sorted tuples are stable. */
export function restoreManifest(items:readonly RestoreEvidence[]):RestoreManifest{
 if(items.length>maxReceipts)throw Error('Oversized restore manifest')
 const ids=new Set<string>(),uids=new Set<string>()
 const tuples=items.map(({request,proof})=>{
  validateRequest(request);validateProof(proof)
  if(ids.has(request.requestId)||uids.has(request.uid))throw Error('Conflicting restore evidence')
  ids.add(request.requestId);uids.add(request.uid)
  return [request.requestId,request.uid,request.requestedAt,proof.generation,proof.sha256]
 }).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)
 return {count:tuples.length,sha256:createHash('sha256').update(JSON.stringify(tuples)).digest('hex')}
}
export async function cleanupRestoredWorkspace(
 records:AsyncIterable<RestoreEvidence>,approved:RestoreManifest,
 verifyMarker:(request:ErasureRequest)=>Promise<void>,
 scrub:(request:ErasureRequest)=>Promise<void>,
){
 if(!Number.isInteger(approved.count)||approved.count<0||approved.count>maxReceipts||!/^[a-f0-9]{64}$/.test(approved.sha256))throw Error('Expected independent restore manifest required')
 const items:RestoreEvidence[]=[]
 for await(const evidence of records){
  if(items.length>=maxReceipts)throw Error('Oversized restore evidence')
  items.push(evidence)
 }
 const actual=restoreManifest(items)
 if(actual.count!==approved.count||actual.sha256!==approved.sha256)throw Error('Restore ledger does not match approved manifest')
 // Validate every exact marker before the first cleanup transaction. The
 // scrub adapter must reverify its own marker under the UID lock.
 for(const item of items)await verifyMarker(item.request)
 for(const item of items)await scrub(item.request)
 return {markersVerified:items.length,workspacesScrubbed:items.length,trafficMayReopen:false as const}
}
