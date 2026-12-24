'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { exportGuestBackup, parseGuestBackup, planGuestRestore, applyGuestRestore, MAX_BACKUP_BYTES, type GuestRestorePlan } from '@/lib/guestTransfer'

export function GuestTransfer(){
 const [plan,setPlan]=useState<GuestRestorePlan|null>(null)
 const [status,setStatus]=useState('')
 const [error,setError]=useState('')
 const [reading,setReading]=useState(false)
 const selection=useRef(0)
 function download(){
  setError('');setStatus('')
  try{
   const {backup,skipped}=exportGuestBackup(localStorage)
   if(!backup.entries.length){setStatus(skipped?'No valid guest records could be backed up. The original records are unchanged.':'No guest records saved in this browser.');return}
   const file=new Blob([JSON.stringify(backup)],{type:'application/json'})
   const url=URL.createObjectURL(file)
   const link=document.createElement('a')
   link.href=url;link.download='crankdoc-guest-backup.json';link.click()
   setTimeout(()=>URL.revokeObjectURL(url),2000)
   setStatus(`Backup prepared with ${backup.entries.length} record${backup.entries.length===1?'':'s'}.${skipped?` ${skipped} unsupported record(s) were left in this browser; keep the original browser available.`:''}`)
  }catch{setError('Could not prepare the backup. Your original browser records are unchanged.')}
 }
 async function selectFile(file:File|undefined){
  const current=++selection.current;setPlan(null);setStatus('');setError('')
  if(!file){setReading(false);return}
  if(file.size>MAX_BACKUP_BYTES){setError('This backup exceeds the supported size.');setReading(false);return}
  setReading(true)
  try{
   const backup=parseGuestBackup(await file.text())
   if(current===selection.current)setPlan(planGuestRestore(localStorage,backup))
  }catch{if(current===selection.current)setError('This is not a valid supported CrankDoc guest backup. Nothing was restored.')}
  finally{if(current===selection.current)setReading(false)}
 }
 function restore(){
  if(!plan)return
  setError('')
  try{
   const count=applyGuestRestore(localStorage,plan)
   setStatus(`${count} record${count===1?'':'s'} restored to this browser. ${plan.conflicts?plan.conflicts+' conflicting record(s) were kept unchanged. ':''}Open a saved diagnosis to verify that its guide revision still matches.`)
   setPlan(null)
   window.dispatchEvent(new Event('crankdoc:jobs-changed'))
   window.dispatchEvent(new StorageEvent('storage',{key:'crankdoc:garage:v1'}))
  }catch{setPlan(null);setError('Restore did not complete. Existing records were not overwritten. Keep your backup file, check free browser storage and choose it again.')}
 }
 return <div className="space-y-5">
  <section className="space-y-3 rounded-[20px] bg-card p-5 shadow-card">
   <h2 className="text-xl font-semibold">Back up guest records</h2>
   <p className="text-sm text-muted-foreground">On the browser or old website where you worked, save your garage, diagnostic notes and attached photos in one file. Keep it private.</p>
   <Button type="button" onClick={download}>Download guest backup</Button>
  </section>
  <section className="space-y-3 rounded-[20px] bg-card p-5 shadow-card">
   <h2 className="text-xl font-semibold">Restore on this browser</h2>
   <p className="text-sm text-muted-foreground">Choose that backup here. It stays on this device and is not uploaded to an account. Existing records are never overwritten; conflicting records remain in the backup.</p>
   <label htmlFor="guest-backup" className="block text-sm font-medium">Choose guest backup file</label>
   <input id="guest-backup" type="file" accept=".json,application/json" onChange={e=>void selectFile(e.target.files?.[0])} className="block w-full text-sm" />
   {reading&&<p role="status">Reading backup…</p>}
   {plan&&<div className="space-y-3 rounded-xl border border-separator p-3" aria-label="Restore preview">
    <p className="font-medium">{plan.additions.length} new record{plan.additions.length===1?'':'s'}</p>
    <p className="text-sm text-muted-foreground">{plan.identical} already present · {plan.conflicts} conflicts to keep unchanged</p>
    <Button type="button" disabled={!plan.additions.length} onClick={restore}>Restore to this device</Button>
   </div>}
  </section>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {status&&<p role="status" className="text-sm">{status}</p>}
  <Link href="/workspace?guest=1" className="inline-flex min-h-11 items-center font-medium text-link">Open guest workspace</Link>
 </div>
}
