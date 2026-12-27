import {GoogleAuth} from 'google-auth-library'
import {type ErasureIntakeConfig} from './erasure-intake-config'
import {readBoundedBody} from './request-body'
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
/** No browser tokens, cookies, UID or content forwarded. On any failure caller
 * must keep suppression and report only a pending, not durable, reference. */
export async function confirmDurableReceipt(config:ErasureIntakeConfig,requestId:string){
 if(!validId(requestId)||!/^https:\/\/crankdoc-erasure-receipt-\d{6,20}\.europe-west1\.run\.app$/.test(config.receiptOrigin))throw Error('Receipt service unavailable')
 const endpoint=config.receiptOrigin+'/receipt'
 const client=await new GoogleAuth().getIdTokenClient(config.receiptOrigin)
 const generated=await client.getRequestHeaders(endpoint),authorization=new Headers(generated).get('authorization')
 if(!authorization||!/^Bearer [A-Za-z0-9_.-]{10,8192}$/.test(authorization))throw Error('Receipt service identity unavailable')
 // Cloud Run IAM checks X-Serverless-Authorization; the independently verified
 // Authorization copy preserves the signed token for application-level checks.
 const response=await fetch(endpoint,{method:'POST',headers:{authorization,'X-Serverless-Authorization':authorization,'Content-Type':'application/json'},body:JSON.stringify({requestId}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)})
 if(response.status!==200||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw Error('Receipt unavailable')
 const raw=await readBoundedBody(response,1024);if(raw===null)throw Error('Receipt unavailable')
 const data:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||!('requestId' in data)||!('durable' in data)||data.requestId!==requestId||data.durable!==true)throw Error('Receipt unavailable')
}
