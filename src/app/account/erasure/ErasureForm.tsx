'use client'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {nativeLogout} from '@/lib/gcp/firebase-browser'
import {announceGarageSignOut} from '@/lib/garageSession'
import {replaceDocument} from '@/lib/documentNavigation'
import {isCompletionCode} from '@/lib/gcp/erasure-completion-code'
import {CompletionCodeNotice} from './CompletionCodeNotice'
const phrase='DELETE MY ACCOUNT'
const isReceipt=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
type Attempt='pending'|'durable'|'not-requested'|'reauthenticate'|'unavailable'
export function ErasureForm({emailAddress,recent,pending,binding,supportEmail,completionEnabled=false}:{emailAddress:string;recent:boolean;pending:boolean;binding:string|null;supportEmail:string;completionEnabled?:boolean}){
 const [confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[hasPending,setHasPending]=useState(pending),[needsRecent,setNeedsRecent]=useState(!recent),[receipt,setReceipt]=useState<string|null>(null),[durable,setDurable]=useState(false),[completionCode,setCompletionCode]=useState<string|null>(null),[message,setMessage]=useState('')
 async function attempt(retry:boolean):Promise<Attempt>{
  try{
   const csrfResponse=await fetch('/api/gcp/session',{method:'GET',credentials:'same-origin',cache:'no-store'})
   const csrfData=await csrfResponse.json() as {csrf?:unknown}
   if(!csrfResponse.ok||typeof csrfData.csrf!=='string')throw Error('Security check unavailable')
   const response=await fetch('/api/gcp/erasure',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(retry?{csrf:csrfData.csrf,action:'retry'}:{csrf:csrfData.csrf,confirm:confirmation,binding})})
   const data=await response.json() as {ok?:boolean;status?:string;requestId?:unknown;code?:string;completionCode?:unknown}
   if(response.status===202&&data.ok===true&&data.status==='durably-received'&&isReceipt(data.requestId)){
    setHasPending(true);setReceipt(data.requestId);setCompletionCode(isCompletionCode(data.completionCode)?data.completionCode:null);setDurable(true);setConfirmation('');announceGarageSignOut();setMessage('Your request has been durably received. Your account is not deleted yet. Save the reference below.');return 'durable'
   }
   if(response.status===503&&data.ok===false&&data.status==='pending-durable-confirmation'&&isReceipt(data.requestId)){
    setHasPending(true);setReceipt(data.requestId);setCompletionCode(null);setDurable(false);setConfirmation('');announceGarageSignOut();setMessage('Access is paused, but durable receipt is not confirmed yet. Retry before signing out.');return 'pending'
   }
   if(response.status===404&&data.code==='not-requested'){setHasPending(false);setMessage('No existing request was found.');return 'not-requested'}
   if(data.code==='reauthenticate'){setNeedsRecent(true);setMessage('Sign in again before making a new request. First check whether a request already exists.');return 'reauthenticate'}
   throw Error('Unknown response')
  }catch{setMessage('Could not confirm the request status. Check for an existing request before signing out or submitting again.');return 'unavailable'}
 }
 async function submit(retry:boolean){setBusy(true);setMessage('');try{await attempt(retry)}finally{setBusy(false)}}
 async function signOutAfterReceipt(){setBusy(true);try{await nativeLogout();announceGarageSignOut();replaceDocument('/workspace')}catch{setMessage('Could not sign out. Please try again.')}finally{setBusy(false)}}
 async function signInAgain(){
  setBusy(true);setMessage('')
  try{
   // Do not lose the only usable verified cookie while a receipt is pending.
   if(await attempt(true)!=='not-requested')return
   await nativeLogout();announceGarageSignOut();replaceDocument('/account')
  }catch{setMessage('Could not sign out. Please try again.')}finally{setBusy(false)}
 }
 return <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-card sm:p-8">
   <h1 className="text-[26px] font-semibold">Delete your account</h1>
   <p className="break-all text-sm text-muted-foreground">Account: {emailAddress}</p>
   <p className="text-sm leading-relaxed">Recording a deletion request pauses access to your synced bikes and diagnostic work. Deletion is irreversible once processed. Files you downloaded and guest records stored on this device are not removed automatically.</p>
   {message&&<p role="status" className="rounded-xl bg-secondary p-3 text-sm">{message}</p>}
   {receipt&&<p className="break-all text-sm">Reference: <strong>{receipt}</strong></p>}
   {durable&&completionCode&&<CompletionCodeNotice code={completionCode}/>}
   {durable&&completionEnabled&&!completionCode&&<p role="status" className="rounded-xl bg-secondary p-3 text-sm">Your request is received, but the private completion code is unavailable. Retry the existing request or contact support before signing out.</p>}
   {!hasPending&&!durable&&!needsRecent&&<div className="space-y-3">
     <label className="block text-sm">Type <strong>{phrase}</strong> to confirm.<Input value={confirmation} onChange={event=>setConfirmation(event.target.value)} autoComplete="off" className="mt-2" disabled={busy}/></label>
     <Button type="button" className="w-full" disabled={busy||confirmation!==phrase||!binding} onClick={()=>void submit(false)}>Request irreversible account deletion</Button>
   </div>}
   {!hasPending&&!durable&&needsRecent&&<div className="space-y-2"><p className="text-sm">A recent sign-in is required before requesting deletion. Sign in again with your account and return here to confirm.</p><Button type="button" variant="outline" disabled={busy} className="w-full" onClick={()=>void signInAgain()}>Check pending status and sign in again</Button></div>}
   {durable&&<Button type="button" variant="outline" disabled={busy} className="w-full" onClick={()=>void signOutAfterReceipt()}>Sign out after saving your reference</Button>}
   {(!durable||completionEnabled&&!completionCode)&&<Button type="button" variant="outline" disabled={busy} className="w-full" onClick={()=>void submit(true)}>Check or retry existing request</Button>}
   <p className="text-xs leading-relaxed text-muted-foreground">If you lose access or cannot confirm a receipt, contact <a className="text-link" href={`mailto:${supportEmail}`}>{supportEmail}</a> with your reference if available. Do not send private completion codes, passwords or verification codes. {completionEnabled&&<a className="text-link" href="/account/erasure/completion">Check with a saved private code.</a>}</p>
 </section>
}
