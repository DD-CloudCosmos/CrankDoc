import {NextResponse} from 'next/server'
import {getErasureCompletionConfig} from '@/lib/gcp/erasure-completion'
import {isCompletionCode} from '@/lib/gcp/erasure-completion-code'
import {readNativeErasureCompletion} from '@/lib/gcp/cloud-sql'
import {readBoundedBody} from '@/lib/gcp/request-body'
import {trustedOrigin} from '@/lib/gcp/session-security'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const json=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})
const unavailable=()=>json({ok:false,code:'unavailable'},404)
/** POST body only; no URL token, cookies, account/provider data or mutation.
 * All invalid/expired/missing-state proofs look identical. Existing Cloud
 * Armor authentication throttle also covers /api/gcp/erasure/completion. */
export async function POST(request:Request){
 const config=getErasureCompletionConfig()
 if(!config)return unavailable()
 if(request.method!=='POST'||!trustedOrigin(request,config.origin)||new URL(request.url).search)return unavailable()
 let code:string
 try{
  const raw=await readBoundedBody(request,256)
  if(raw===null)return unavailable()
  const body:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('code' in body)||!isCompletionCode(body.code))return unavailable()
  code=body.code
 }catch{return unavailable()}
 try{
  const status=await readNativeErasureCompletion(code)
  return status?json({ok:true,status},200):unavailable()
 }catch{return json({ok:false,code:'unavailable'},503)}
}
