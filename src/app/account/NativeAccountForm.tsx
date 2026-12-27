'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {ArrowRight,LockKeyhole} from 'lucide-react'
import {beginNativeOAuth,finishNativeOAuth,nativeLogout} from '@/lib/gcp/firebase-browser'
import {replaceDocument} from '@/lib/documentNavigation'
import {announceGarageSignOut} from '@/lib/garageSession'

type Provider='google'|'apple'
const messageForError=(error:unknown)=>{
 const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):''
 if(code==='auth/too-many-requests')return 'Too many attempts. Please wait a moment before trying again.'
 if(code==='auth/popup-closed-by-user'||code==='auth/cancelled-popup-request')return 'Sign-in cancelled. You can try again.'
 return 'Could not complete Google sign-in. Please try again or continue as a guest.'
}
export function NativeAccountForm({signedIn,emailAddress,next,providers,registrationEnabled=false,erasureEnabled=false}:{signedIn:boolean;emailAddress?:string;next:string;providers:Provider[];registrationEnabled?:boolean;erasureEnabled?:boolean}){
 const googleEnabled=providers.includes('google')
 const [busy,setBusy]=useState(googleEnabled&&!signedIn),[error,setError]=useState(''),[message,setMessage]=useState('')
 useEffect(()=>{
  if(signedIn||!googleEnabled)return
  let active=true
  void finishNativeOAuth().then(result=>{if(active&&result)replaceDocument(next)}).catch(e=>{if(active)setError(messageForError(e))}).finally(()=>{if(active)setBusy(false)})
  return()=>{active=false}
 },[next,signedIn,googleEnabled])
 async function social(){
  if(!googleEnabled)return
  setBusy(true);setError('');setMessage('Opening secure sign-in…')
  try{await beginNativeOAuth('google')}catch(error){setError(messageForError(error));setMessage('');setBusy(false)}
 }
 async function logout(){
  setBusy(true);setError('')
  try{await nativeLogout();announceGarageSignOut();replaceDocument('/workspace')}catch{setError('Could not sign out. Please try again.');setBusy(false)}
 }
 return <section className="rounded-[20px] bg-card p-5 shadow-card sm:p-8">
  <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><LockKeyhole aria-hidden className="h-4 w-4"/> Private workspace</p>
  <h1 className="text-[30px] font-semibold tracking-[-0.03em]">{signedIn?'Your account':'Sign in to your workshop'}</h1>
  <p className="my-4 text-[15px] leading-relaxed text-muted-foreground">Keep your bikes and diagnostic work private, and open them on your other devices.</p>
  {error&&<p role="alert" className="mb-4 rounded-xl bg-danger-background p-3 text-danger-foreground text-sm">{error}</p>}
  {message&&<p role="status" className="mb-4 rounded-xl bg-secondary p-3 text-sm">{message}</p>}
  {signedIn?<div className="space-y-3"><p className="text-sm break-all text-muted-foreground">{emailAddress}</p><Button disabled={busy} className="w-full" variant="outline" onClick={()=>void logout()}>{busy?'Signing out…':'Sign out'}</Button><a href="/garage" className="flex min-h-11 items-center justify-center text-sm font-medium text-link">Back to workshop</a>{erasureEnabled&&<a href="/account/erasure" className="flex min-h-11 items-center justify-center text-sm text-danger-foreground">Delete account</a>}</div>:
   <div className="space-y-3">
    {googleEnabled?<><Button type="button" disabled={busy} className="h-14 w-full justify-between" onClick={()=>void social()}>Continue with Google<ArrowRight aria-hidden/></Button><p className="text-center text-sm text-muted-foreground">{registrationEnabled?'Your Google account verifies your identity. No password to remember.':'Account creation is not open yet. Existing accounts can sign in.'}</p></>:<p role="status" className="rounded-xl bg-secondary p-3 text-sm">Sign-in is unavailable. You can continue as a guest.</p>}
    {erasureEnabled&&<a href="/account/erasure" className="flex min-h-11 items-center justify-center text-sm text-link">Check an existing deletion request</a>}
   </div>}
 </section>
}
