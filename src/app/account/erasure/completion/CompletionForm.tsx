'use client'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {isCompletionCode} from '@/lib/gcp/erasure-completion-code'
// Staging is protected by Google-managed IAP, which needs its own browser
// transport cookie. The status API never reads CrankDoc account cookies.
// The production and all other hosts continue to omit credentials entirely.
export function completionFetchCredentials(environment:string|undefined,origin:string):RequestCredentials{
 return environment==='staging'&&origin==='https://crankdoc-web-422326180444.europe-west1.run.app'?'same-origin':'omit'
}
export function CompletionForm({supportEmail}:{supportEmail:string}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function check(){
  setMessage('')
  if(!isCompletionCode(code.trim())){setMessage('Enter the private completion code you saved, not the request reference.');return}
  setBusy(true)
  try{
   const response=await fetch('/api/gcp/erasure/completion',{method:'POST',credentials:completionFetchCredentials(process.env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT,window.location.origin),cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code.trim()})})
   const data=await response.json() as {ok?:unknown;status?:unknown}
   if(response.ok&&data.ok===true&&data.status==='complete'){setCode('');setMessage('Your account deletion has been verified as complete. Downloaded files and guest records on your device are not removed automatically.')}
   else if(response.ok&&data.ok===true&&data.status==='pending'){setCode('');setMessage('Your deletion request is still being processed. It has not been verified complete.')}
   else setMessage('Completion status is unavailable. Check your private code or contact support.')
  }catch{setMessage('Completion status is unavailable. Try again or contact support.')}finally{setBusy(false)}
 }
 return <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-card sm:p-8">
  <h1 className="text-[26px] font-semibold">Check deletion completion</h1>
  <p className="text-sm leading-relaxed text-muted-foreground">No sign-in required. Enter the private completion code saved when your deletion request was received. This shows status only; it cannot start a request or reopen your account.</p>
  <label className="block text-sm">Private completion code<Input className="mt-2" value={code} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={event=>setCode(event.target.value)} disabled={busy} maxLength={128}/></label>
  <Button type="button" className="w-full" disabled={busy||!code.trim()} onClick={()=>void check()}>{busy?'Checking…':'Check completion'}</Button>
  {message&&<p role="status" className="rounded-xl bg-secondary p-3 text-sm">{message}</p>}
  <p className="text-xs leading-relaxed text-muted-foreground">If your code is lost or expired, contact <a className="text-link" href={`mailto:${supportEmail}`}>{supportEmail}</a> with your request reference if available. Do not send your private code, passwords, or verification codes.</p>
 </section>
}
