'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {beginNativeOAuth,finishErasureOAuth,type RecoveryResult} from '@/lib/gcp/firebase-browser'
import {CompletionCodeNotice} from './CompletionCodeNotice'
type Provider='google'|'apple'
export function RecoveryForm({providers,supportEmail,completionEnabled=false}:{providers:Provider[];supportEmail:string;completionEnabled?:boolean}){
 const googleEnabled=providers.includes('google')
 const [busy,setBusy]=useState(googleEnabled),[result,setResult]=useState<RecoveryResult|null>(null),[error,setError]=useState('')
 useEffect(()=>{
  if(!googleEnabled)return
  let active=true;void finishErasureOAuth().then(r=>{if(active&&r)setResult(r)}).catch(()=>{if(active)setError('Could not verify an existing receipt. Try again or contact support.')}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}
 },[googleEnabled])
 async function social(){if(!googleEnabled)return;setBusy(true);setError('');setResult(null);try{await beginNativeOAuth('google')}catch{setError('Could not start secure verification. Try again.');setBusy(false)}}
 return <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-card sm:p-8">
   <h1 className="text-[26px] font-semibold">Check an existing deletion request</h1>
   <p className="text-sm leading-relaxed text-muted-foreground">Verify your identity using the same account. This only checks a previous request; it does not reopen your workspace or create a deletion request.</p>
   {error&&<p role="alert" className="rounded-xl bg-danger-background p-3 text-sm text-danger-foreground">{error}</p>}
   {result&&<div role="status" className="rounded-xl bg-secondary p-3 text-sm">{result.status==='not-requested'?<p>No existing request was found.</p>:<><p>{result.status==='durable'?'Your request was durably received. This is not confirmation deletion has finished.':'Your request is pending and is not yet durably confirmed.'}</p><p className="mt-2 break-all">Reference: <strong>{result.requestId}</strong></p>{result.status==='durable'&&result.completionCode&&<CompletionCodeNotice code={result.completionCode}/>}</>}</div>}
   {googleEnabled?<Button type="button" className="w-full" variant="outline" disabled={busy} onClick={()=>void social()}>Verify with Google</Button>:<p role="status" className="text-sm text-muted-foreground">Verification is unavailable. Contact support with your reference.</p>}
   <p className="text-xs leading-relaxed text-muted-foreground">If verification is unavailable because your identity has already been disabled or deleted, contact <a className="text-link" href={`mailto:${supportEmail}`}>{supportEmail}</a> with your saved reference if you have it. Never send private completion codes, passwords, verification codes or access tokens. {completionEnabled&&<a className="text-link" href="/account/erasure/completion">Check with a saved private code without signing in.</a>}</p>
 </section>
}
