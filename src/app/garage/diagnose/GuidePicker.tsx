/* eslint-disable @next/next/no-location-assign-relative-destination -- refresh private route and avoid stale cached account data. */
'use client'

import { useState, useRef } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createSyncedDiagnosticJob } from '../actions'
import type { DiagnosticTree } from '@/types/database.types'
import { matchesSymptom } from '@/lib/diagnosticScope'

export function GuidePicker({ ownerId, garageBikeId, catalogueBikeId, exact, general }: {
  ownerId: string;garageBikeId:string|null;catalogueBikeId:string|null;exact:DiagnosticTree[];general:DiagnosticTree[]
}) {
  const [query,setQuery]=useState('')
  const [busy,setBusy]=useState<string|null>(null)
  const [error,setError]=useState('')
  const ids=useRef(new Map<string,string>())
  async function start(guideId:string) {
    if(busy)return
    setBusy(guideId);setError('')
    if(!ids.current.has(guideId))ids.current.set(guideId,crypto.randomUUID())
    try {
      const result=await createSyncedDiagnosticJob({garageBikeId,catalogueBikeId,guideId,requestId:ids.current.get(guideId)},ownerId)
      if(!result.ok){setError(result.error);return}
      window.location.assign('/garage/diagnose/'+encodeURIComponent(result.data.id))
    } catch {setError('Could not start this case. Try again.')} finally {setBusy(null)}
  }
  const exactMatches=exact.filter(tree=>matchesSymptom(tree,query))
  const generalMatches=general.filter(tree=>matchesSymptom(tree,query))
  const renderList=(trees:DiagnosticTree[])=><ul className="divide-y divide-separator rounded-[18px] bg-card shadow-card">{trees.map(tree=><li key={tree.id}><button type="button" disabled={busy!==null} onClick={()=>void start(tree.id)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left"><span className="min-w-0 flex-1 text-[16px] font-medium">{busy===tree.id?'Opening case…':tree.title}</span><ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground"/></button></li>)}</ul>
  return <div className="space-y-5">
    <label className="block text-[15px] font-medium">Find a symptom<div className="relative mt-2"><Search aria-hidden className="absolute left-3 top-3.5 h-5 w-5 text-muted-foreground"/><Input className="h-12 pl-10" placeholder="e.g. won't start, battery, brake" value={query} onChange={event=>setQuery(event.target.value)} /></div></label>
    {error&&<p role="alert" className="rounded-xl bg-danger-background p-3 text-sm text-danger-foreground">{error}</p>}
    {exactMatches.length>0&&<section><h2 className="mb-2 text-[18px] font-semibold">Model-specific guides</h2>{renderList(exactMatches)}</section>}
    {generalMatches.length>0&&<section><h2 className="mb-2 text-[18px] font-semibold">General troubleshooting</h2><p className="mb-3 text-sm text-muted-foreground">These are not exact-model procedures. Verify components and manufacturer specifications before work.</p>{renderList(generalMatches)}</section>}
    {!exactMatches.length&&!generalMatches.length&&<p className="rounded-xl bg-card p-4 text-sm text-muted-foreground">No matching guides. Try another symptom or choose a different motorcycle.</p>}
    {query&&<Button variant="ghost" onClick={()=>setQuery('')}>Clear search</Button>}
  </div>
}
