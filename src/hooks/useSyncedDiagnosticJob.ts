'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { saveSyncedDiagnosticJob } from '@/app/garage/actions'
import type { SyncedDiagnosticJob } from '@/lib/syncedGarage'
import type { DiagnosticJob } from '@/lib/diagnosticJob'

export type SyncStatus = 'synced' | 'saving' | 'unsaved' | 'error' | 'conflict'

/** One request at a time: later edits use the revision returned by the prior save.
 * Never overwrite across devices after a revision conflict. Private cases never use localStorage. */
export function useSyncedDiagnosticJob(remote: SyncedDiagnosticJob|undefined, owner: string|undefined, job: DiagnosticJob) {
  const [status,setStatus]=useState<SyncStatus>('synced')
  const [error,setError]=useState('')
  const [savedSnapshot,setSavedSnapshot]=useState(()=>remote?JSON.stringify(remote.job):'')
  const saved=useRef(remote?JSON.stringify(remote.job):'')
  const latest=useRef(job)
  const revision=useRef(remote?.revision??0)
  const running=useRef(false)
  const blocked=useRef(false)
  const conflicted=useRef(false)
  const mounted=useRef(false)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const pending=useRef(false)
  const identifier=remote?.id

  const flush=useCallback(async ()=>{
    if(!identifier||!owner||running.current||blocked.current)return
    running.current=true
    try {
      while(mounted.current&&!blocked.current) {
        const toSave=latest.current
        const check=JSON.stringify(toSave)
        if(check===saved.current){pending.current=false;setStatus('synced');setError('');break}
        setStatus('saving')
        try {
          const result=await saveSyncedDiagnosticJob(identifier,revision.current,toSave,owner)
          if(!mounted.current)return
          if(!result.ok){blocked.current=true;conflicted.current=result.code==='conflict';setStatus(conflicted.current?'conflict':'error');setError(result.error);break}
          revision.current=result.data.revision
          // The server validated this snapshot; compare to the submitted snapshot,
          // not server-generated timestamps, when deciding whether another save is needed.
          saved.current=check
          setSavedSnapshot(check)
        } catch {if(mounted.current){blocked.current=true;setStatus('error');setError('Connection interrupted. Your latest changes are not synced.')}break}
      }
    } finally { running.current=false }
  },[identifier,owner])

  useEffect(()=>{
    mounted.current=true
    const warn=(event:BeforeUnloadEvent)=>{if(pending.current||running.current){event.preventDefault();event.returnValue=''}}
    if(identifier)window.addEventListener('beforeunload',warn)
    return()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);window.removeEventListener('beforeunload',warn)}
  },[identifier])

  useEffect(()=>{
    latest.current=job
    if(!identifier||!owner)return
    pending.current=JSON.stringify(job)!==saved.current
    if(!pending.current||blocked.current)return
    if(timer.current)clearTimeout(timer.current)
    timer.current=setTimeout(()=>void flush(),250)
    return()=>{if(timer.current)clearTimeout(timer.current)}
  },[job,identifier,owner,flush])

  function retry() {
    if(conflicted.current)return
    blocked.current=false;void flush()
  }
  return {status: remote&&JSON.stringify(job)!==savedSnapshot&&status==='synced'?'unsaved' as SyncStatus:status,error,retry}
}
