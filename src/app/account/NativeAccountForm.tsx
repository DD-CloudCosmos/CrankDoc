'use client'
import { useEffect,useState,type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ArrowRight,Eye,EyeOff,LockKeyhole } from 'lucide-react'
import { beginNativeOAuth,finishNativeOAuth,nativeEmailSignIn,nativeEmailRegistration,nativePasswordRecovery,nativeLogout } from '@/lib/gcp/firebase-browser'
import { replaceDocument } from '@/lib/documentNavigation'
import { announceGarageSignOut } from '@/lib/garageSession'

type Mode='sign-in'|'register'|'recover'
type Provider='google'|'apple'
const messageForError=(error:unknown)=>{
  const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):''
  if(code==='auth/account-exists-with-different-credential')return 'An account already uses this email. Sign in with the method you originally used.'
  if(code==='auth/popup-closed-by-user'||code==='auth/cancelled-popup-request')return 'Sign-in cancelled. You can try again.'
  if(error instanceof Error && error.message==='Confirm your email address before signing in.')return error.message
  if(code==='auth/too-many-requests')return 'Too many attempts. Please wait a moment before trying again.'
  // Avoid exposing provider tokens, email existence or internal diagnostics.
  return 'Could not complete sign-in. Check your details or try again.'
}
export function NativeAccountForm({signedIn,emailAddress,next,providers,registrationEnabled=false,erasureEnabled=false}:{signedIn:boolean;emailAddress?:string;next:string;providers:Provider[];registrationEnabled?:boolean;erasureEnabled?:boolean}){
  const [mode,setMode]=useState<Mode>('sign-in')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [visible,setVisible]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(signedIn||!providers.length)return
    let active=true
    void finishNativeOAuth().then(result=>{if(active&&result)replaceDocument(next)}).catch(e=>{if(active)setError(messageForError(e))})
    return()=>{active=false}
  },[next,signedIn,providers.length])
  function switchMode(value:Mode){if(value==='register'&&!registrationEnabled)return;setMode(value);setPassword('');setVisible(false);setError('');setMessage('')}
  async function submit(event:FormEvent){
    event.preventDefault();setBusy(true);setError('');setMessage('')
    try{
      if(mode==='register'){if(!registrationEnabled)throw new Error('Registration is disabled');await nativeEmailRegistration(email,password);setPassword('');setMessage('Check your email to confirm your new account.')}
      else if(mode==='recover'){await nativePasswordRecovery(email);setMessage('If an account uses that email, a recovery link has been requested.')}
      else{await nativeEmailSignIn(email,password);setPassword('');replaceDocument(next)}
    }catch(error){setError(messageForError(error))}
    finally{setBusy(false)}
  }
  async function social(provider:Provider){
    setBusy(true);setError('');setMessage('Opening secure sign-in…')
    try{await beginNativeOAuth(provider)}
    catch(error){setError(messageForError(error));setMessage('');setBusy(false)}
  }
  async function logout(){
    setBusy(true);setError('')
    try{await nativeLogout();announceGarageSignOut();replaceDocument('/workspace')}
    catch{setError('Could not sign out. Please try again.');setBusy(false)}
  }
  return <section className="rounded-[20px] bg-card p-5 shadow-card sm:p-8">
    <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><LockKeyhole aria-hidden className="h-4 w-4"/> Private workspace</p>
    <h1 className="text-[30px] font-semibold tracking-[-0.03em]">{signedIn?'Your account':mode==='register'?'Create your account':mode==='recover'?'Reset your password':'Welcome back'}</h1>
    <p className="my-4 text-[15px] leading-relaxed text-muted-foreground">Keep your bikes and diagnostic work private, and open them on your other devices.</p>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-danger-background p-3 text-danger-foreground text-sm">{error}</p>}
    {message&&<p role="status" className="mb-4 rounded-xl bg-secondary p-3 text-sm">{message}</p>}
    {signedIn?<div className="space-y-3"><p className="text-sm break-all text-muted-foreground">{emailAddress}</p><Button disabled={busy} className="w-full" variant="outline" onClick={()=>void logout()}>{busy?'Signing out…':'Sign out'}</Button><a href="/garage" className="flex min-h-11 items-center justify-center text-sm font-medium text-link">Back to workshop</a>{erasureEnabled&&<a href="/account/erasure" className="flex min-h-11 items-center justify-center text-sm text-danger-foreground">Delete account</a>}</div>:
      <>
      {mode!=='recover'&&providers.length>0&&<div className="mb-5 space-y-3">
        {providers.map(provider=><Button type="button" key={provider} disabled={busy} variant="outline" className="h-12 w-full justify-between" onClick={()=>void social(provider)}>Continue with {provider==='google'?'Google':'Apple'}<ArrowRight aria-hidden/></Button>)}
        <p className="pt-2 text-center text-sm text-muted-foreground">Or use your email</p>
      </div>}
      <form className="space-y-4" onSubmit={submit}>
        <label className="block font-medium text-[15px]">Email<Input value={email} onChange={event=>setEmail(event.target.value)} type="email" autoComplete="email" required className="mt-2 h-12"/></label>
        {mode!=='recover'&&<label className="block font-medium text-[15px]">Password<div className="relative mt-2"><Input value={password} onChange={event=>setPassword(event.target.value)} type={visible?'text':'password'} required minLength={mode==='register'?8:undefined} autoComplete={mode==='register'?'new-password':'current-password'} className="h-12 pr-12"/><button type="button" aria-label={visible?'Hide password':'Show password'} className="absolute right-0 top-0 h-12 w-12 grid place-items-center text-muted-foreground" onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff className="h-5 w-5"/>:<Eye className="h-5 w-5"/>}</button></div></label>}
        {mode==='sign-in'&&<button type="button" className="min-h-11 text-[14px] text-link" onClick={()=>switchMode('recover')}>Forgot password?</button>}
        <Button type="submit" className="w-full h-14 justify-between" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create account':mode==='recover'?'Send recovery link':'Sign in'}<ArrowRight aria-hidden/></Button>
        {(registrationEnabled||mode!=='sign-in')&&<button type="button" className="min-h-11 w-full text-center text-sm text-link" onClick={()=>switchMode(mode==='sign-in'?'register':'sign-in')}>{mode==='sign-in'?'Create an account':'Back to sign in'}</button>}
      </form>
      {erasureEnabled&&<a href="/account/erasure" className="mt-3 flex min-h-11 items-center justify-center text-sm text-link">Check an existing deletion request</a>}
      </>}
  </section>
}
