/* eslint-disable @next/next/no-html-link-for-pages -- private routes deliberately use full-document navigation, not a cached app-router transition. */
import { redirect } from 'next/navigation'
import { Bike, ChevronRight } from 'lucide-react'
import { getAppAccount } from '@/lib/app-account'
import { readReference,readReferenceOne } from '@/lib/gcp/reference-repository'
import { createServerClient } from '@/lib/supabase/server'
import { getSyncedWorkspace } from '../actions'
import { getGarageBikeData } from '@/lib/garageBikes.server'
import { generalGuidesForBike } from '@/lib/diagnosticScope'
import { PrivateGarage } from '../PrivateGarage'
import { GuidePicker } from './GuidePicker'
import { PageContainer, PageHeader } from '@/components/PageHeader'
import { bikeLabel } from '@/components/workspace/WorkspaceView'
import type { DiagnosticTree } from '@/types/database.types'

export const dynamic='force-dynamic'
export default async function PrivateDiagnosePage({searchParams}:{searchParams:Promise<{garageBike?:string;catalogue?:string}>}) {
  const account=await getAppAccount()
  if(!account)redirect('/account?next=/garage/diagnose')
  const [workspace,params]=await Promise.all([getSyncedWorkspace(account.userId),searchParams])
  if(!workspace.ok)return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow><p role="alert">{workspace.error}</p></PageContainer></PrivateGarage>
  const saved=params.garageBike?workspace.bikes.find(b=>b.id===params.garageBike):null
  const selected=Boolean(saved||params.catalogue)
  if(params.garageBike&&!saved)return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow><p role="alert">This motorcycle is not in your garage.</p><a className="text-link" href="/garage/diagnose">Choose a motorcycle</a></PageContainer></PrivateGarage>
  if(selected) {
    const catalogueId=saved?saved.catalogueBikeId:params.catalogue==='general'?null:params.catalogue??null
    const db=account.native?null:createServerClient()
    const [bike,allGeneral,allExact]=db ? await Promise.all([
      catalogueId ? db.from('motorcycles').select('*').eq('id',catalogueId).single() : Promise.resolve({data:null,error:null}),
      db.from('diagnostic_trees').select('*').is('motorcycle_id',null).order('title'),
      catalogueId ? db.from('diagnostic_trees').select('*').eq('motorcycle_id',catalogueId).order('title') : Promise.resolve({data:[],error:null}),
    ]) : await Promise.all([
      catalogueId?readReferenceOne('motorcycles',{filters:[{column:'id',op:'eq',value:catalogueId}]}).then(data=>({data,error:null})):Promise.resolve({data:null,error:null}),
      readReference('diagnostic_trees',{filters:[{column:'motorcycle_id',op:'is-null'}],order:[{column:'title'}]}).then(x=>({data:x.rows,error:null})),
      catalogueId?readReference('diagnostic_trees',{filters:[{column:'motorcycle_id',op:'eq',value:catalogueId}],order:[{column:'title'}]}).then(x=>({data:x.rows,error:null})):Promise.resolve({data:[],error:null})
    ])
    const failed=Boolean(bike.error||allGeneral.error||allExact.error||(catalogueId&&!bike.data))
    const general=bike.data?generalGuidesForBike(allGeneral.data??[],bike.data.category):allGeneral.data??[]
    const exact=(allExact.data??[]) as DiagnosticTree[]
    return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow className="py-4">
      <a href="/garage/diagnose" className="inline-flex min-h-11 items-center text-link">← Motorcycle</a>
      <PageHeader eyebrow={saved?bikeLabel(saved):bike.data?`${bike.data.make} ${bike.data.model}`:'General troubleshooting'} title="What's the symptom?" className="mb-4"/>
      {failed?<p role="alert">Could not load compatible guides. <a href="/garage/diagnose" className="text-link">Choose again</a></p>:<GuidePicker ownerId={account.userId} garageBikeId={saved?.id??null} catalogueBikeId={catalogueId} exact={exact} general={general}/>}
    </PageContainer></PrivateGarage>
  }
  const {bikes}=await getGarageBikeData()
  return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow className="py-4">
    <a href="/garage" className="inline-flex min-h-11 items-center text-link">← Workshop</a>
    <PageHeader title="Choose a motorcycle" subtitle="Start a new diagnostic case." className="mb-5"/>
    {workspace.bikes.length>0&&<section className="mb-5"><h2 className="mb-2 font-semibold text-[18px]">My garage</h2><ul className="divide-y divide-separator rounded-[18px] bg-card shadow-card">{workspace.bikes.map(bike=><li key={bike.id}><a href={'/garage/diagnose?garageBike='+encodeURIComponent(bike.id)} className="flex min-h-[64px] items-center gap-3 px-4"><Bike aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1"><p className="font-semibold">{bike.nickname||bikeLabel(bike)}</p>{bike.nickname&&<p className="text-sm text-muted-foreground">{bikeLabel(bike)}</p>}</div><ChevronRight aria-hidden className="h-5 w-5 text-muted-foreground"/></a></li>)}</ul></section>}
    <a href="/garage/bikes" className="mb-3 inline-flex min-h-11 items-center text-link">Add a bike to my garage</a>
    <section><h2 className="mb-2 text-[18px] font-semibold">Other motorcycle</h2><a href="/garage/diagnose?catalogue=general" className="flex min-h-[56px] items-center justify-between rounded-[18px] bg-card px-4 font-medium shadow-card">General troubleshooting <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden/></a>
    <details className="mt-3 rounded-[18px] bg-card px-4 shadow-card"><summary className="min-h-12 cursor-pointer py-3 text-[15px] font-medium">Choose from the catalogue</summary><ul className="divide-y divide-separator">{bikes.map(bike=><li key={bike.id}><a href={'/garage/diagnose?catalogue='+encodeURIComponent(bike.id)} className="flex min-h-12 items-center py-2 text-sm">{bike.make} {bike.model} {bike.generation||bike.yearStart||''}</a></li>)}</ul></details></section>
  </PageContainer></PrivateGarage>
}
