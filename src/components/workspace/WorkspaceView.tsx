import { ArrowRight, Bike, ChevronRight, ClipboardList, Cloud, Gauge, Plus, Wrench } from 'lucide-react'
import type { GarageBike, SyncedJobSummary } from '@/lib/syncedGarage'
import { Button } from '@/components/ui/button'

export function bikeLabel(bike: GarageBike) {
  return [bike.make, bike.model, bike.year].filter(Boolean).join(' ')
}

export function WorkspaceView({ bikes, jobs, demo = false }: { bikes: GarageBike[]; jobs: SyncedJobSummary[]; demo?: boolean }) {
  const ordered = [...jobs].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
  const latest = ordered.find(job => job.outcome === 'unconfirmed')
  const recent = ordered.filter(job => job.id !== latest?.id).slice(0, 5)
  const href = (path: string) => demo ? '/diagnose' : path
  const jobHref = (id: string) => href('/garage/diagnose/' + encodeURIComponent(id))
  return <div className="mx-auto max-w-[1024px] px-4 pb-8 pt-5 sm:px-7 sm:pt-8">
    {demo && <p role="note" className="mb-4 rounded-xl bg-caution-background p-3 text-sm text-caution-foreground">Design preview · Fictional bikes and case. This is not a signed-in account. Links open guest diagnosis.</p>}
    <header className="mb-5 flex items-center justify-between gap-3">
      <div><p className="mb-1 text-[13px] text-muted-foreground">Your private workshop</p><h1 className="text-[36px] font-semibold leading-none tracking-[-0.045em] sm:text-[44px]">Workshop</h1></div>
      <a href={demo ? "/preview/account" : "/account?manage=1"} className="flex min-h-11 items-center gap-1.5 rounded-full border border-separator px-3 text-[12px] font-medium text-muted-foreground"><Cloud aria-hidden className="h-4 w-4" /> {demo ? 'Sample' : 'Account'}</a>
    </header>
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-9">
      <div className="min-w-0 space-y-5">
        <section className="relative overflow-hidden rounded-[24px] bg-[#1B242B] p-5 text-[#F5F5F7] sm:p-7" aria-labelledby="main-action">
          <div className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.12em] text-[#BAC4CB]"><Wrench aria-hidden className="h-4 w-4" />{latest ? 'In progress' : 'Ready when you are'}</div>
          <h2 id="main-action" className="mt-4 max-w-[24ch] text-[29px] font-semibold leading-tight tracking-[-0.035em] sm:text-[34px]">{latest ? latest.title : 'What needs fixing?'}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[#C8D0D6]">{latest ? [latest.bikeName, `Step ${latest.steps}`].filter(Boolean).join(' · ') : 'Choose a motorcycle and follow the checks to narrow down the fault.'}</p>
          <Button asChild size="lg" className="mt-6 h-14 w-full justify-between px-5"><a href={latest ? jobHref(latest.id) : href('/garage/diagnose')}>{latest ? 'Resume diagnosis' : 'Start a diagnosis'}<ArrowRight aria-hidden /></a></Button>
          {latest && <a className="mt-2 flex min-h-11 items-center justify-center gap-1.5 text-[14px] font-medium text-[#E4E7EA]" href={href('/garage/diagnose')}><Plus aria-hidden className="h-4 w-4" /> Start a new diagnosis</a>}
        </section>

        <section aria-labelledby="garage-title">
          <div className="mb-2 flex items-center justify-between gap-3"><h2 id="garage-title" className="text-[22px] font-semibold tracking-[-0.025em]">My garage</h2><a href={demo ? '/diagnose' : '/garage/bikes'} className="flex min-h-11 items-center gap-1 text-[14px] font-medium text-link">{bikes.length ? 'Manage' : 'Add bike'} <ChevronRight className="h-4 w-4" aria-hidden /></a></div>
          {bikes.length ? <ul className="divide-y divide-separator overflow-hidden rounded-[18px] bg-card shadow-card">
            {bikes.slice(0,5).map(bike => <li key={bike.id}><a href={href('/garage/diagnose?garageBike='+encodeURIComponent(bike.id))} className="flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-accent/50">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-secondary text-muted-foreground"><Bike aria-hidden className="h-6 w-6" strokeWidth={1.6} /></div>
              <div className="min-w-0 flex-1"><p className="break-words font-semibold">{bike.nickname || bikeLabel(bike)}</p>{bike.nickname && <p className="break-words text-[13px] text-muted-foreground">{bikeLabel(bike)}</p>}</div><ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
            </a></li>)}
          </ul> : <div className="rounded-[18px] bg-card p-5 shadow-card"><p className="text-[15px] font-medium">Add your first motorcycle</p><p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">Keep separate records for each bike, even if they are the same model.</p><a href={demo ? '/diagnose' : '/garage/bikes'} className="mt-2 inline-flex min-h-11 items-center gap-2 text-link font-medium"><Plus aria-hidden className="h-4 w-4" /> Add motorcycle</a></div>}
        </section>
      </div>
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="cases-title">
          <div className="mb-2 flex items-center justify-between gap-3"><h2 id="cases-title" className="text-[22px] font-semibold tracking-[-0.025em]">Recent cases</h2>{jobs.length>0&&<a href={href("/garage/cases")} className="flex min-h-11 items-center gap-1 text-[14px] font-medium text-link">View cases <ChevronRight className="h-4 w-4" aria-hidden /></a>}</div>
          {recent.length ? <ul className="divide-y divide-separator rounded-[18px] bg-card shadow-card">{recent.map(job => <li key={job.id}><a className="flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-accent/50" href={jobHref(job.id)}><ClipboardList className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /><div className="min-w-0 flex-1"><p className="break-words text-[15px] font-semibold">{job.title}</p><p className="text-[13px] text-muted-foreground">{job.outcome === 'resolved' ? 'Rider reports resolved' : job.outcome === 'needs-mechanic' ? 'Professional check needed' : 'Not confirmed'} · {job.bikeName || 'General'}</p></div><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /></a></li>)}</ul> : <p className="rounded-[18px] bg-card p-4 text-[14px] leading-relaxed text-muted-foreground shadow-card">{latest ? 'Other diagnostic cases will appear here.' : 'Your saved work will appear here once you start a diagnosis.'}</p>}
        </section>
        <section aria-labelledby="reference-title">
          <h2 id="reference-title" className="mb-2 text-[20px] font-semibold tracking-[-0.025em]">Reference</h2>
          <div className="divide-y divide-separator rounded-[18px] bg-card shadow-card">
            {[{label:'Fault code lookup',path:'/dtc',icon:Gauge},{label:'Motorcycle reference',path:'/bikes',icon:Bike},{label:'Roadside checks',path:'/roadside',icon:Wrench}].map(({label,path,icon:Icon}) => <a key={path} href={path} className="flex min-h-[52px] items-center gap-3 px-4 text-[15px] hover:bg-accent/50"><Icon aria-hidden className="h-5 w-5 text-muted-foreground" strokeWidth={1.7}/><span className="flex-1">{label}</span><ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground"/></a>)}
          </div>
        </section>
        <p className="text-[13px] leading-relaxed text-muted-foreground">Guidance, not a certified diagnosis. Follow manufacturer procedures and seek qualified help for safety-critical work.</p>
      </div>
    </div>
  </div>
}
