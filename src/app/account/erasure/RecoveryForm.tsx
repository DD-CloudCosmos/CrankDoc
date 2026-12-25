'use client'
import {useEffect,useState,type FormEvent} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {beginNativeOAuth,finishErasureOAuth,recoverErasureWithEmail,type RecoveryResult} from '@/lib/gcp/firebase-browser'
type Provider='google'|'apple'
export function RecoveryForm({providers,supportEmail}:{providers:Provider[];supportEmail:string}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(providers.length>0),[result,setResult]=useState<RecoveryResult|null>(null),[error,setError]=useState('')
 useEffect(()=>{
  if(!providers.length)return
  let active=true;void finishErasureOAuth().then(r=>{if(active&&r)setResult(r)}).catch(()=>{if(active)setError('Could not verify an existing receipt. Try again or contact support.')}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}
 },[providers.length])
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setError('');setResult(null);try{setResult(await recoverErasureWithEmail(email,password))}catch{setError('Could not verify an existing receipt. Try again or contact support.')}finally{setPassword('');setBusy(false)}}
 async function social(provider:Provider){setBusy(true);setError('');setResult(null);try{await beginNativeOAuth(provider)}catch{setError('Could not start secure verification. Try again.');setBusy(false)}}
 return <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-card sm:p-8">
   <h1 className="text-[26px] font-semibold">Check an existing deletion request</h1>
   <p className="text-sm leading-relaxed text-muted-foreground">Verify your identity using the same account. This only checks a previous request; it does not reopen your workspace or create a deletion request.</p>
   {error&&<p role="alert" className="rounded-xl bg-danger-background p-3 text-sm text-danger-foreground">{error}</p>}
   {result&&<div role="status" className="rounded-xl bg-secondary p-3 text-sm">{result.status==='not-requested'?<p>No existing request was found.</p>:<><p>{result.status==='durable'?'Your request was durably received. This is not confirmation deletion has finished.':'Your request is pending and is not yet durably confirmed.'}</p><p className="mt-2 break-all">Reference: <strong>{result.requestId}</strong></p></>}</div>}
   {providers.map(provider=><Button type="button" className="w-full" variant="outline" key={provider} disabled={busy} onClick={()=>void social(provider)}>Verify with {provider==='google'?'Google':'Apple'}</Button>)}
   <form onSubmit={submit} className="space-y-3"><label className="block text-sm">Email<Input className="mt-2" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy}/></label><label className="block text-sm">Password<Input className="mt-2" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy}/></label><Button type="submit" disabled={busy} className="w-full">{busy?'Checking…':'Verify and check receipt'}</Button></form>
   <p className="text-xs leading-relaxed text-muted-foreground">If verification is unavailable because your identity has already been disabled or deleted, contact <a className="text-link" href={`mailto:${supportEmail}`}>{supportEmail}</a> with your saved reference if you have it. Never send passwords, verification codes or access tokens.</p>
 </section>
}
