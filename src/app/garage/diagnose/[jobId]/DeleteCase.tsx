'use client'
/* eslint-disable @next/next/no-location-assign-relative-destination -- refresh private route after confirmed deletion */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { deleteSyncedDiagnosticJob } from '../../actions'
export function DeleteCase({id,ownerId}:{id:string;ownerId:string}) {
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function remove() {
    setBusy(true);setError('')
    try {const result=await deleteSyncedDiagnosticJob(id,ownerId);if(!result.ok){setError(result.error);return}window.location.assign('/garage/cases')}
    catch {setError('Could not delete the case. Try again.')}finally{setBusy(false)}
  }
  return <details className="mt-4"><summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground">Manage case</summary>
    {confirm?<div className="space-y-2 rounded-xl bg-caution-background p-3"><p className="text-sm">Permanently remove this case and its attachments from your synced workspace? Export a report first if you need to keep it.</p>{error&&<p role="alert" className="text-danger-foreground">{error}</p>}<Button variant="destructive" disabled={busy} onClick={()=>void remove()}>Delete case</Button><Button variant="ghost" disabled={busy} onClick={()=>setConfirm(false)}>Keep case</Button></div>:<button className="min-h-11 text-sm text-danger-foreground" onClick={()=>setConfirm(true)}>Delete saved case</button>}
  </details>
}
