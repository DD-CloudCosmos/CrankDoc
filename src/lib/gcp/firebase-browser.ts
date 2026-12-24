'use client'
// This module is used only by the native GCP account UI after the secure
// same-origin OAuth helper route is deployed. Never initialize on guest pages.
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, setPersistence, inMemoryPersistence, GoogleAuthProvider, OAuthProvider,
  signInWithRedirect, getRedirectResult, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, signOut, type User } from 'firebase/auth'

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
  await signOut(browserAuth())
}
export async function beginNativeOAuth(provider:'google'|'apple') {
  const auth=await authForLogin()
  const oauth=provider==='google'?new GoogleAuthProvider():new OAuthProvider('apple.com')
  // Only authenticate. No additional Google Drive or other API permissions.
  await signInWithRedirect(auth,oauth)
}
let redirectCompletion:Promise<boolean>|undefined
export function finishNativeOAuth():Promise<boolean> {
  if(!redirectCompletion)redirectCompletion=(async()=>{
    const auth=browserAuth()
    const result=await getRedirectResult(auth)
    if(!result)return false
    await establishSession(result.user)
    return true
  })()
  return redirectCompletion
}
export async function nativeEmailSignIn(email:string,password:string) {
  const auth=await authForLogin()
  const {user}=await signInWithEmailAndPassword(auth,email,password)
  try {await establishSession(user)} catch(error){await signOut(auth);throw error}
}
export async function nativeEmailRegistration(email:string,password:string) {
  const auth=await authForLogin()
  const {user}=await createUserWithEmailAndPassword(auth,email,password)
  try { await sendEmailVerification(user,{url:window.location.origin+'/account'}) }
  finally {await signOut(auth)}
}
export async function nativePasswordRecovery(email:string) {
  await sendPasswordResetEmail(await authForLogin(),email,{url:window.location.origin+'/account'})
}
export async function nativeLogout() {
  const nonce=await csrf()
  const response=await fetch('/api/gcp/session',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({csrf:nonce,logout:true})})
  if(!response.ok)throw new Error('Could not sign out. Retry.')
  await signOut(browserAuth())
}
