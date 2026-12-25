// Server-only candidate. A marker is not a durable acknowledgment; the gated
// route must obtain independent verification before claiming durable intake.
import { cookies } from 'next/headers'
import { getNativeIdentityConfig } from './identity-config'
import { withNativeErasureRequest,withNativeErasureStatus } from './cloud-sql'
import { readBoundedBody } from './request-body'
import { CSRF_COOKIE,SESSION_COOKIE,equalCsrf,trustedOrigin,erasureConfirmationBinding } from './session-security'

type InternalResult={ok:true;requestId:string}|{ok:false;code:'invalid'|'unavailable'|'reauthenticate'|'sign-in-required'|'not-requested'}
/** Records only a pending suppression marker. An internal receipt is NOT
 * confirmation of durable intake, Firebase revocation or account deletion. */
export async function requestNativeErasure(request:Request):Promise<InternalResult>{
  if(process.env.CRANKDOC_GCP_WORKLOAD!=='public'||process.env.CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED!=='true')return {ok:false,code:'unavailable'}
  const config=getNativeIdentityConfig()
  if(!config)return {ok:false,code:'unavailable'}
  if(request.method!=='POST'||!trustedOrigin(request,config.origin))return {ok:false,code:'invalid'}
  let body:unknown
  try{
    const raw=await readBoundedBody(request,2048)
    if(raw===null)return {ok:false,code:'invalid'}
    body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  }catch{return {ok:false,code:'invalid'}}
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(body,'csrf'))return {ok:false,code:'invalid'}
  const input=body as {csrf:unknown;confirm?:unknown;action?:unknown;binding?:unknown}
  const creating=Object.keys(input).length===3&&Object.hasOwn(input,'confirm')&&Object.hasOwn(input,'binding')&&input.confirm==='DELETE MY ACCOUNT'
  const retrying=Object.keys(input).length===2&&Object.hasOwn(input,'action')&&input.action==='retry'
  if(!creating&&!retrying)return {ok:false,code:'invalid'}
  try{
    const store=await cookies()
    if(!equalCsrf(store.get(CSRF_COOKIE)?.value,input.csrf))return {ok:false,code:'invalid'}
    if(creating&&!equalCsrf(erasureConfirmationBinding(store.get(SESSION_COOKIE)?.value),input.binding))return {ok:false,code:'invalid'}
    if(retrying){
      const existing=await withNativeErasureStatus(async(db,uid)=>{
        const {rows}=await db.query<{request_id:string}>('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',[uid])
        if(rows.length>1)throw Error('Receipt unavailable')
        return {requestId:rows[0]?.request_id??null}
      })
      if(existing===null)return {ok:false,code:'sign-in-required'}
      return existing.requestId===null?{ok:false,code:'not-requested'}:{ok:true,requestId:existing.requestId}
    }
    const receipt=await withNativeErasureRequest(async(db,uid)=>{
      // The role's forced RLS and trigger enforce the verified UID. The unique
      // key makes an abandoned response/retry return the same pending request.
      await db.query('INSERT INTO public.account_erasure_requests(identity_uid) VALUES($1) ON CONFLICT(identity_uid) DO NOTHING',[uid])
      const {rows}=await db.query<{request_id:string}>('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',[uid])
      if(rows.length!==1||typeof rows[0].request_id!=='string')throw new Error('Receipt unavailable')
      return rows[0].request_id
    })
    return receipt===null?{ok:false,code:'reauthenticate'}:{ok:true,requestId:receipt}
  }catch{return {ok:false,code:'unavailable'}}
}
