'use client'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
/** Kept in memory only. Do not copy this code into a URL, storage, email
 * or analytics event; it reveals generic status to its holder only. */
export function CompletionCodeNotice({code}:{code:string}){
 const [copied,setCopied]=useState(false)
 async function copy(){try{await navigator.clipboard.writeText(code);setCopied(true)}catch{setCopied(false)}}
 return <div className="space-y-3 rounded-xl border border-separator p-3">
  <h2 className="text-sm font-semibold">Save your private completion code</h2>
  <p className="text-xs leading-relaxed text-muted-foreground">Use it to check whether deletion has finished without signing in. It cannot reopen your account. Keep it somewhere private; it expires. Do not send it by email.</p>
  <code className="block break-all rounded-lg bg-secondary p-3 text-xs select-all">{code}</code>
  <Button type="button" variant="outline" className="w-full" onClick={()=>void copy()}>{copied?'Copied':'Copy completion code'}</Button>
  <a className="text-sm text-link" href="/account/erasure/completion">Check deletion completion</a>
 </div>
}
