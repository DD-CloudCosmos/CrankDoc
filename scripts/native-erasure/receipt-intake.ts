import {readBoundedBody} from '../../src/lib/gcp/request-body'
import {type ErasureRequest,type ReceiptProof,type Ledger,validateRequest,validRequestId,validateProof} from './workflow'
export type ReceiptState=ErasureRequest&{phase:number;receipt:ReceiptProof|null}
export type ReceiptRepository={load():Promise<ReceiptState>;record(proof:ReceiptProof):Promise<void>}
export type DurableReceipt={requestId:string;durable:true}
function validate(state:ReceiptState,id:string){validateRequest(state);if(state.requestId!==id||!Number.isInteger(state.phase)||state.phase<0||state.phase>5||state.phase===0&&state.receipt!==null||state.phase>0&&!state.receipt)throw Error('Receipt scope unavailable')}
/** Private writer only; no provider dependency. The caller holds the shared
 * exclusive request lock. Verify live independent proof on every response. */
export async function confirmReceipt(id:string,repo:ReceiptRepository,ledger:Ledger):Promise<DurableReceipt>{
 if(!validRequestId(id))throw Error('Invalid request ID')
 let state=await repo.load();validate(state,id)
 if(state.phase===0){
  const original=state,proof=await ledger.ensure(state);validateProof(proof);await repo.record(proof)
  state=await repo.load();validate(state,id)
  if(state.phase<1||state.uid!==original.uid||state.requestedAt!==original.requestedAt||state.receipt?.generation!==proof.generation||state.receipt?.sha256!==proof.sha256)throw Error('Receipt not recorded')
 }
 if(!state.receipt)throw Error('Receipt unavailable')
 await ledger.verify(state,state.receipt)
 return {requestId:id,durable:true}
}
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
/** IAM gateway plus independent source-level signed caller verification. */
export async function handleReceiptRequest(request:Request,origin:string,verifyCaller:(token:string)=>Promise<boolean>,confirm:(requestId:string)=>Promise<DurableReceipt>){
 if(request.method!=='POST'||request.url!==origin+'/receipt'||request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Not found'},404)
 const auth=request.headers.get('authorization')??''
 if(!/^Bearer [A-Za-z0-9_.-]{10,8192}$/.test(auth))return json({error:'Forbidden'},403)
 try{if(!await verifyCaller(auth.slice(7)))return json({error:'Forbidden'},403)}catch{return json({error:'Forbidden'},403)}
 let value:unknown
 try{const raw=await readBoundedBody(request,1024);if(raw===null)return json({error:'Invalid request'},400);value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return json({error:'Invalid request'},400)}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||!('requestId' in value)||!validRequestId(value.requestId))return json({error:'Invalid request'},400)
 try{const result=await confirm(value.requestId);if(result.requestId!==value.requestId||result.durable!==true)throw Error('Wrong receipt');return json({requestId:value.requestId,durable:true},200)}catch{return json({error:'Receipt unavailable'},503)}
}
