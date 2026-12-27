import { redirect } from 'next/navigation'
import { ChevronRight, ClipboardList } from 'lucide-react'
import { getAppAccount } from '@/lib/app-account'
import { getSyncedWorkspace } from '../actions'
import { PrivateGarage } from '../PrivateGarage'
import { DeleteCase } from '../diagnose/[jobId]/DeleteCase'
import { PageContainer, PageHeader } from '@/components/PageHeader'
export const dynamic='force-dynamic'
export default async function CasesPage() {
  const account=await getAppAccount()
  if(!account)redirect('/account?next=/garage/cases')
  const workspace=await getSyncedWorkspace(account.userId)
  return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow>
    <a className="inline-flex min-h-11 items-center text-link" href="/garage">← Workshop</a>
    <PageHeader title="My cases" subtitle="Your latest saved diagnostic work."/>
    {!workspace.ok?<p role="alert">{workspace.error}</p>:workspace.jobs.length===0?<p className="text-muted-foreground">No saved cases yet.</p>:<ul className="divide-y divide-separator rounded-[18px] bg-card shadow-card">{workspace.jobs.map(job=><li key={job.id}><a href={'/garage/diagnose/'+encodeURIComponent(job.id)} className="flex min-h-[72px] items-center gap-3 px-4 py-3"><ClipboardList className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden/><div className="min-w-0 flex-1"><p className="break-words font-semibold">{job.title}</p><p className="text-sm text-muted-foreground">{job.bikeName||'General'} · {job.outcome==='resolved'?'Rider reports resolved':job.outcome==='needs-mechanic'?'Professional check needed':'Not confirmed'}</p></div><ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground"/></a><div className="px-4 pb-2"><DeleteCase id={job.id} ownerId={account.userId}/></div></li>)}</ul>}
    {workspace.ok&&workspace.jobs.length===100&&<p className="mt-3 text-sm text-muted-foreground">Showing the 100 most recently updated cases.</p>}
  </PageContainer></PrivateGarage>
}
