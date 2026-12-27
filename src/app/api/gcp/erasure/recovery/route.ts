import {NextResponse} from 'next/server'
import {cookies} from 'next/headers'
import {getErasureRecoveryConfig} from '@/lib/gcp/erasure-intake-config'
import {withNativeErasureStatusByIdToken} from '@/lib/gcp/cloud-sql'
import {confirmDurableReceipt} from '@/lib/gcp/erasure-receipt-client'
import {completionCodeForReceipt} from '@/lib/gcp/erasure-completion'
import {readBoundedBody} from '@/lib/gcp/request-body'
import {CSRF_COOKIE,equalCsrf,trustedOrigin} from '@/lib/gcp/session-security'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const json=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
/** Recover only an existing receipt for a freshly authenticated provider UID.
 * Never create a request, disclose workspace data or issue a session cookie. */
export async function POST(request:Request){
 const config=getErasureRecoveryConfig()
 if(!config)return json({ok:false,code:'unavailable'},404)
 if(request.method!=='POST'||!trustedOrigin(request,config.origin))return json({ok:false,code:'invalid'},403)
 let token:string
 try{
  const raw=await readBoundedBody(request,20000)
  if(raw===null)return json({ok:false,code:'invalid'},413)
  const body:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!('csrf' in body)||!('idToken' in body)||typeof body.idToken!=='string'||!body.idToken||body.idToken.length>16000)return json({ok:false,code:'invalid'},400)
  if(!equalCsrf((await cookies()).get(CSRF_COOKIE)?.value,body.csrf))return json({ok:false,code:'invalid'},403)
  token=body.idToken
 }catch{return json({ok:false,code:'invalid'},400)}
 let existing:{requestId:string|null}|null
 try{existing=await withNativeErasureStatusByIdToken(token,async(db,uid)=>{
  const {rows}=await db.query<{request_id:string}>('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',[uid]);if(rows.length>1)throw Error('Receipt unavailable');return {requestId:rows[0]?.request_id??null}
 })}catch{return json({ok:false,code:'unavailable'},503)}
 if(existing===null)return json({ok:false,code:'sign-in-required'},401)
 if(existing.requestId===null)return json({ok:false,code:'not-requested'},404)
 try{await confirmDurableReceipt(config,existing.requestId);const completionCode=completionCodeForReceipt(config,existing.requestId);return json({ok:true,status:'durably-received',requestId:existing.requestId,...(completionCode?{completionCode}:{})},202)}catch{return json({ok:false,status:'pending-durable-confirmation',requestId:existing.requestId},503)}
}
