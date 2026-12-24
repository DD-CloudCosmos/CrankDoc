/* eslint-disable @next/next/no-location-assign-relative-destination -- refresh private route and avoid stale cached account data. */
'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Bike, ChevronRight, Plus } from 'lucide-react'
import { addGarageBike, updateGarageBike, deleteGarageBike } from '../actions'
import type { GarageBike } from '@/lib/syncedGarage'
import type { GarageBikeOption } from '@/lib/garage'
import { bikeLabel } from '@/components/workspace/WorkspaceView'

export function BikeManager({ bikes, catalogue, ownerId }: { bikes: GarageBike[]; catalogue: GarageBikeOption[]; ownerId: string }) {
  const [editing, setEditing] = useState<GarageBike | 'new' | null>(null)
  const [model, setModel] = useState('')
  const [make, setMake] = useState('')
  const [customModel, setCustomModel] = useState('')
  const [year, setYear] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error,setError] = useState('')
  function edit(bike: GarageBike | 'new') {
    setEditing(bike);setModel(bike === 'new' ? '' : bike.catalogueBikeId ?? 'custom');setMake(bike === 'new' ? '' : bike.make);setCustomModel(bike === 'new' ? '' : bike.model);setYear(bike === 'new' ? '' : String(bike.year ?? ''));setNickname(bike === 'new' ? '' : bike.nickname ?? '');setConfirmDelete(false);setError('')
  }
  async function save(event: FormEvent) {
    event.preventDefault();if(!editing || !model)return;setBusy(true);setError('')
    try {
      const input = {catalogueBikeId:model==='custom'?null:model,make,model:customModel,year:year?Number(year):null,nickname}
      const result = editing==='new' ? await addGarageBike(input,ownerId) : await updateGarageBike(editing.id,input,ownerId)
      if(!result.ok) {setError(result.error);return} window.location.assign('/garage/bikes')
    } catch {setError('Could not save your motorcycle. Please try again.')} finally {setBusy(false)}
  }
  async function remove() {
    if(!editing || editing==='new')return;setBusy(true);setError('')
    try {const result=await deleteGarageBike(editing.id,ownerId);if(!result.ok){setError(result.error);return};window.location.assign('/garage/bikes')}
    catch {setError('Could not remove the motorcycle. Please try again.')} finally {setBusy(false)}
  }
  return <div className="space-y-4">
    {editing ? <section className="rounded-[20px] bg-card p-5 shadow-card">
      <h2 className="mb-4 text-[23px] font-semibold">{editing==='new'?'Add motorcycle':'Edit motorcycle'}</h2>
      <form className="space-y-4" onSubmit={save}>
        <label className="block text-[15px] font-medium">Model<select className="mt-2 block h-12 w-full rounded-xl border border-separator bg-background px-3" required value={model} onChange={event=>setModel(event.target.value)}><option value="">Choose a model</option>{catalogue.map(bike=><option key={bike.id} value={bike.id}>{bike.make} {bike.model} {bike.generation||bike.yearStart||''}{!bike.generation&&bike.yearEnd&&bike.yearEnd!==bike.yearStart?`–${bike.yearEnd}`:''}</option>)}<option value="custom">Other model / not listed</option></select></label>
        {model==='custom'&&<div className="grid gap-3 sm:grid-cols-2"><label className="text-[15px] font-medium">Make<Input required maxLength={100} value={make} onChange={e=>setMake(e.target.value)} className="mt-2 h-12" /></label><label className="text-[15px] font-medium">Model<Input required maxLength={100} value={customModel} onChange={e=>setCustomModel(e.target.value)} className="mt-2 h-12" /></label></div>}
        <label className="block text-[15px] font-medium">Model year (optional)<Input type="number" min={1885} max={2100} value={year} onChange={e=>setYear(e.target.value)} className="mt-2 h-12"/></label>
        <label className="block text-[15px] font-medium">Nickname (optional)<Input maxLength={80} value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="e.g. Weekend bike" className="mt-2 h-12"/></label>
        {error&&<p role="alert" className="rounded-xl bg-danger-background p-3 text-danger-foreground text-sm">{error}</p>}
        <Button type="submit" className="h-12 w-full" disabled={busy}>{busy?'Saving…':'Save motorcycle'}</Button>
        <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={()=>setEditing(null)}>Cancel</Button>
        {editing!=='new' && (confirmDelete ? <div className="space-y-2 rounded-xl bg-caution-background p-3 text-sm"><p>Remove this motorcycle? Bikes with saved cases cannot be removed.</p><Button type="button" variant="destructive" disabled={busy} onClick={()=>void remove()}>Remove motorcycle</Button><Button type="button" variant="ghost" onClick={()=>setConfirmDelete(false)}>Keep motorcycle</Button></div> : <button type="button" disabled={busy} className="min-h-11 w-full text-sm text-danger-foreground" onClick={()=>setConfirmDelete(true)}>Remove motorcycle</button>)}
      </form>
    </section> : <>
      <Button className="h-12 w-full sm:w-auto" onClick={()=>edit('new')}><Plus aria-hidden/> Add motorcycle</Button>
      <ul className="divide-y divide-separator rounded-[20px] bg-card shadow-card">{bikes.map(bike=><li key={bike.id}><button onClick={()=>edit(bike)} className="flex min-h-[72px] w-full items-center gap-3 px-4 text-left"><Bike aria-hidden className="h-6 w-6 text-muted-foreground"/><div className="min-w-0 flex-1"><p className="font-semibold break-words">{bike.nickname||bikeLabel(bike)}</p>{bike.nickname&&<p className="text-sm text-muted-foreground">{bikeLabel(bike)}</p>}</div><ChevronRight aria-hidden className="h-5 w-5 text-muted-foreground"/></button></li>)}</ul>
      {!bikes.length&&<p className="text-[15px] text-muted-foreground">Your garage is empty. Add a bike to keep its own diagnostic history.</p>}
    </>}
  </div>
}
