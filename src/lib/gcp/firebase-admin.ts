// Server-only. Use ADC assigned to the Cloud Run workload, not a downloaded key.
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getNativeIdentityConfig } from './identity-config'
import { SESSION_COOKIE, verifiedIdentity, type VerifiedIdentity } from './session-security'
import { cookies } from 'next/headers'

export function nativeAdminAuth() {
  const config=getNativeIdentityConfig()
  if(!config)throw new Error('Native identity disabled')
  const name='crankdoc-gcp-'+config.projectId
  const app=getApps().find(candidate=>candidate.name===name)??initializeApp({credential:applicationDefault(),projectId:config.projectId},name)
  if(app.options.projectId!==config.projectId)throw new Error('Wrong identity project')
  return getAuth(app)
}

/** Verify every private server action; checking revocation is deliberate. */
export async function getNativeIdentity(recent=false):Promise<VerifiedIdentity|null> {
  if(!getNativeIdentityConfig())return null
  try {
    const token=(await cookies()).get(SESSION_COOKIE)?.value
    if(!token)return null
    const claims=await nativeAdminAuth().verifySessionCookie(token,true)
    return verifiedIdentity(claims,recent)
  } catch {return null}
}

/** Verify a fresh provider ID token only for the receipt recovery operation.
 * This does not issue a normal workspace session or accept a caller's UID. */
export async function getFreshNativeTokenIdentity(token:unknown):Promise<VerifiedIdentity|null>{
 if(!getNativeIdentityConfig()||typeof token!=='string'||!token||token.length>16000)return null
 try{return verifiedIdentity(await nativeAdminAuth().verifyIdToken(token,true),true)}catch{return null}
}
