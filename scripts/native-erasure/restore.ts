import {Storage} from '@google-cloud/storage'
import {GcsLedgerStore,parseReceipt} from './ledger'
import {type ErasureRequest,validateRequest} from './workflow'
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
export async function* readRestoreLedger(project:string,bucketName:string):AsyncGenerator<ErasureRequest>{
 if(!/^crankdoc-staging-[a-z0-9-]{1,14}$/.test(project)||bucketName!==project+'-erasure-ledger')throw Error('Wrong restore ledger')
 const bucket=new Storage({projectId:project}).bucket(bucketName),store=new GcsLedgerStore(bucket)
 for await(const file of bucket.getFilesStream({prefix:'requests/'})){
  const generation=String(file.metadata.generation??'')
  if(!/^\d{1,24}$/.test(generation))throw Error('Missing listed receipt generation')
  const object=await store.read(file.name,generation)
  yield parseReceipt(project,file.name,object.bytes)
 }
}
