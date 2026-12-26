'use client'
import {isCompletionCode} from './erasure-completion-code'
// This module is used only by the native GCP account UI after the secure
// same-origin OAuth helper route is deployed. Never initialize on guest pages.
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, setPersistence, inMemoryPersistence, GoogleAuthProvider,
  signInWithRedirect, getRedirectResult, signOut, type User } from 'firebase/auth'

function browserAuth() {
  const projectId=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const authDomain=process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  const apiKey=process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  const appId=process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  // Firebase mobile redirect requires same-origin authDomain; do not silently
  // use cross-site firebaseapp.com helper (third-party storage failures).
  if(!projectId||!authDomain||!apiKey||!appId||typeof window==='undefined'||window.location.protocol!=='https:'||window.location.hostname!==authDomain)throw new Error('Native OAuth is not configured for this origin.')
  const name='crankdoc-gcp-browser-'+projectId
  const app=getApps().find(candidate=>candidate.name===name)??initializeApp({projectId,authDomain,apiKey,appId},name)
  if(app.options.projectId!==projectId)throw new Error('Wrong identity project')
  return getAuth(app)
}
async function authForLogin() {
  const auth=browserAuth()
  await setPersistence(auth,inMemoryPersistence)
  return auth
}
async function csrf():Promise<string> {
  const response=await fetch('/api/gcp/session',{method:'GET',credentials:'same-origin',cache:'no-store'})
  const result=await response.json() as {csrf?:unknown;error?:string}
  if(!response.ok||typeof result.csrf!=='string')throw new Error(result.error||'Secure sign-in is unavailable.')
  return result.csrf
}
async function establishSession(user:User) {
  if(!user.emailVerified)throw new Error('Confirm your email address before signing in.')
  const token=await user.getIdToken(true)
  const nonce=await csrf()
  const response=await fetch('/api/gcp/session',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,csrf:nonce})})
  const result=await response.json() as {ok?:boolean;error?:string}
  if(!response.ok||result.ok!==true)throw new Error(result.error||'Could not establish your account session.')
  // The protected HttpOnly cookie is authoritative. Do not retain tokens in
  // localStorage, or collect social provider access/refresh tokens.
}
export async function beginNativeOAuth(provider:'google'|'apple') {
  // Deliberately refuse unapproved providers even if called outside the UI.
  if(provider!=='google')throw new Error('Only Google sign-in is available.')
  const auth=await authForLogin()
  const oauth=new GoogleAuthProvider()
  // Only authenticate. No additional Google Drive or other API permissions.
  await signInWithRedirect(auth,oauth)
}
let redirectCompletion:Promise<boolean>|undefined
export function finishNativeOAuth():Promise<boolean> {
  if(!redirectCompletion)redirectCompletion=(async()=>{
    const auth=browserAuth()
    const result=await getRedirectResult(auth)
    if(!result)return false
    try {await establishSession(result.user);return true}
    finally {await signOut(auth)}
  })()
  return redirectCompletion
}
export async function nativeLogout() {
  const nonce=await csrf()
  const response=await fetch('/api/gcp/session',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({csrf:nonce,logout:true})})
  if(!response.ok)throw new Error('Could not sign out. Retry.')
  await signOut(browserAuth())
}

export type RecoveryResult={status:'durable'|'pending';requestId:string;completionCode?:string}|{status:'not-requested'}
async function recoverReceiptUser(user:User):Promise<RecoveryResult>{
 if(!user.emailVerified)throw Error('Secure verification unavailable')
 const idToken=await user.getIdToken(true),nonce=await csrf()
 const response=await fetch('/api/gcp/erasure/recovery',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken,csrf:nonce})})
 const data=await response.json() as {ok?:unknown;status?:unknown;requestId?:unknown;code?:unknown;completionCode?:unknown}
 const id=typeof data.requestId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.requestId)?data.requestId:null
 if(response.status===202&&data.ok===true&&data.status==='durably-received'&&id)return {status:'durable',requestId:id,...(isCompletionCode(data.completionCode)?{completionCode:data.completionCode}:{})}
 if(response.status===503&&data.ok===false&&data.status==='pending-durable-confirmation'&&id)return {status:'pending',requestId:id}
 if(response.status===404&&data.code==='not-requested')return {status:'not-requested'}
 throw Error('Receipt verification unavailable')
}
/** Only the receipt-specific endpoint gets this fresh ID token. No normal
 * session exchange; browser auth remains memory-only and is cleared. */
let receiptRedirectCompletion:Promise<RecoveryResult|null>|undefined
export function finishErasureOAuth():Promise<RecoveryResult|null>{
 if(!receiptRedirectCompletion)receiptRedirectCompletion=(async()=>{
  const auth=browserAuth()
  try{const result=await getRedirectResult(auth);return result?await recoverReceiptUser(result.user):null}finally{await signOut(auth)}
 })()
 return receiptRedirectCompletion
}
