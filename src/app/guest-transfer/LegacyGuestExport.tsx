'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { exportGuestBackup } from '@/lib/guestTransfer'

export function LegacyGuestExport(){
 const [status,setStatus]=useState('')
 const [error,setError]=useState('')
 function download(){
  setError('');setStatus('')
  try{
   const {backup,skipped}=exportGuestBackup(localStorage)
   if(!backup.entries.length){setStatus(skipped?'No valid guest records could be backed up. Original records remain unchanged.':'No guest records saved in this browser.');return}
   const file=new Blob([JSON.stringify(backup)],{type:'application/json'})
   const url=URL.createObjectURL(file)
   const link=document.createElement('a');link.href=url;link.download='crankdoc-guest-backup.json';link.click()
   setTimeout(()=>URL.revokeObjectURL(url),2000)
   setStatus(`Backup prepared with ${backup.entries.length} record${backup.entries.length===1?'':'s'}.${skipped?` ${skipped} unsupported record(s) were left in this browser; keep this original browser available.`:''}`)
  }catch{setError('Could not prepare the backup. Your original browser records are unchanged.')}
 }
 return <div className="space-y-4 rounded-[20px] bg-card p-5 shadow-card">
  <h2 className="text-xl font-semibold">Back up guest records</h2>
  <p className="text-sm text-muted-foreground">Save your garage, diagnostic notes and attached photos in one private file. Your existing records are not deleted or sent to a server. Keep the backup for use with the new CrankDoc site.</p>
  <Button type="button" onClick={download}>Download guest backup</Button>
  {status&&<p role="status" className="text-sm">{status}</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </div>
}
