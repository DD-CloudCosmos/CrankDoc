import { timingSafeEqual, randomBytes, createHmac } from 'node:crypto'

export const SESSION_COOKIE='__Host-crankdoc-gcp-session'
export const CSRF_COOKIE='__Host-crankdoc-gcp-csrf'
export const SESSION_MS=5*24*60*60*1000
export const CSRF_MS=10*60*1000
export function makeCsrf() {return randomBytes(32).toString('base64url')}
export function equalCsrf(cookie:unknown, body:unknown):boolean {
  if(typeof cookie!=='string'||typeof body!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(cookie)||!/^[A-Za-z0-9_-]{43}$/.test(body))return false
  return timingSafeEqual(Buffer.from(cookie),Buffer.from(body))
}
export function trustedOrigin(request:Request,origin:string):boolean {
  // Require exact Origin for browser mutation, not forwarded host or Referer.
  return request.headers.get('origin')===origin&&request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json'
}
/** Bind a displayed irreversible confirmation to the exact protected session,
 * without exposing the cookie or accepting a client user identifier. */
export function erasureConfirmationBinding(token:unknown):string|null{
 if(typeof token!=='string'||!token||token.length>16000)return null
 return createHmac('sha256',token).update('crankdoc-erasure-confirmation-v1').digest('base64url')
}
export type VerifiedIdentity={uid:string;email:string;provider:string}
export function verifiedIdentity(claims:{uid?:unknown;email?:unknown;email_verified?:unknown;auth_time?:unknown;firebase?:{sign_in_provider?:unknown}},recent=false,now=Math.floor(Date.now()/1000)):VerifiedIdentity|null {
  const {uid,email,email_verified,auth_time}=claims
  const provider=claims.firebase?.sign_in_provider
  if(typeof uid!=='string'||uid.length<1||uid.length>128||uid.includes('\0')||typeof email!=='string'||!email||email.length>320||email_verified!==true||typeof provider!=='string'||!['password','google.com','apple.com'].includes(provider))return null
  if(recent&&(typeof auth_time!=='number'||!Number.isFinite(auth_time)||auth_time>now+5||now-auth_time>300))return null
  return {uid,email,provider}
}
