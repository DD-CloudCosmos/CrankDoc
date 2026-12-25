import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getNativeIdentityConfig } from '@/lib/gcp/identity-config'
import { nativeAdminAuth } from '@/lib/gcp/firebase-admin'
import { withNativeSessionAdmission } from '@/lib/gcp/cloud-sql'
import { readBoundedBody } from '@/lib/gcp/request-body'
import { makeCsrf, equalCsrf, trustedOrigin, verifiedIdentity, SESSION_COOKIE, CSRF_COOKIE, SESSION_MS, CSRF_MS } from '@/lib/gcp/session-security'

export const runtime='nodejs'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'}
const json=(payload:unknown,status=200)=>NextResponse.json(payload,{status,headers})
const unavailable=()=>json({error:'Account access is not available in this environment.'},503)
const opts={secure:true,httpOnly:true,sameSite:'lax' as const,path:'/'}
export async function GET(){
  if(!getNativeIdentityConfig())return unavailable()
  const token=makeCsrf()
  const response=json({csrf:token})
  response.cookies.set(CSRF_COOKIE,token,{...opts,maxAge:CSRF_MS/1000})
  return response
}
export async function POST(request:Request){
  const config=getNativeIdentityConfig()
  if(!config)return unavailable()
  if(!trustedOrigin(request,config.origin))return json({error:'Invalid request.'},403)
  try {
    const raw=await readBoundedBody(request,20000)
    if(raw===null)return json({error:'Invalid request.'},413)
    const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)) as {csrf?:unknown;idToken?:unknown;logout?:unknown}
    const stored=(await cookies()).get(CSRF_COOKIE)?.value
    if(!equalCsrf(stored,body.csrf))return json({error:'This sign-in attempt expired. Reload and try again.'},403)
    if(body.logout===true){
      const response=json({ok:true})
      response.cookies.set(SESSION_COOKIE,'',{...opts,maxAge:0})
      response.cookies.set(CSRF_COOKIE,'',{...opts,maxAge:0})
      return response
    }
    if(typeof body.idToken!=='string'||!body.idToken||body.idToken.length>16000)return json({error:'Invalid authentication.'},400)
    const auth=nativeAdminAuth()
    const claims=await auth.verifyIdToken(body.idToken,true)
    const identity=verifiedIdentity(claims,true)
    if(!identity)return json({error:'Sign in again using a verified email, Google or Apple account.'},401)
    const idToken=body.idToken
    const session=await withNativeSessionAdmission(identity,()=>auth.createSessionCookie(idToken,{expiresIn:SESSION_MS}))
    const response=json({ok:true})
    response.cookies.set(SESSION_COOKIE,session,{...opts,maxAge:SESSION_MS/1000})
    response.cookies.set(CSRF_COOKIE,'',{...opts,maxAge:0})
    return response
  } catch {return json({error:'Could not establish a secure session. Sign in again.'},401)}
}
