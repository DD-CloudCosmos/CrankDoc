'use client'
import { useSyncExternalStore } from 'react'
import Link from 'next/link'

const PREFIX = 'crankdoc:job:v1:'
interface JobSummary { treeId: string; bikeId: string; title: string; bikeName?: string; updatedAt: string; outcome?: string; steps: number }
const EMPTY = '[]'

function snapshot(): string {
  try {
    const jobs: JobSummary[] = []
    for (let i=0;i<localStorage.length;i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(PREFIX)) continue
      const [treeId,bikeId] = key.slice(PREFIX.length).split(':')
      if (!/^[a-zA-Z0-9-]+$/.test(treeId) || !/^[a-zA-Z0-9-]+$/.test(bikeId)) continue
      try {
        const item = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (!item || typeof item.title !== 'string' || typeof item.updatedAt !== 'string' || !Array.isArray(item.history) || (item.history.length < 2 && !Object.values(item.observations ?? {}).some(Boolean) && !item.photo)) continue
        jobs.push({treeId,bikeId,title:item.title.slice(0,200),bikeName: typeof item.bikeName==='string' ? item.bikeName.slice(0,200) : undefined,updatedAt:item.updatedAt,outcome:item.outcome,steps:item.history.length})
      } catch { /* ignore corrupted records */ }
    }
    return JSON.stringify(jobs.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,8))
  } catch { return EMPTY }
}
function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener('crankdoc:jobs-changed',callback)
  return () => { window.removeEventListener('storage',callback); window.removeEventListener('crankdoc:jobs-changed',callback) }
}
export function RecentDiagnosticJobs({ compact = false }: { compact?: boolean } = {}) {
  const saved = useSyncExternalStore(subscribe,snapshot,()=>EMPTY)
  const jobs = JSON.parse(saved) as JobSummary[]
  if (!jobs.length) return null
  const list = <ul className="divide-y divide-separator">{jobs.map(job=><li key={`${job.treeId}:${job.bikeId}`} className="py-3"><Link className="block text-link" href={`/diagnose/${encodeURIComponent(job.treeId)}${job.bikeId==='general'?'':`?bike=${encodeURIComponent(job.bikeId)}`}`}>{job.title}<span className="block text-[13px] text-muted-foreground">{job.bikeName ?? 'General guide'} · {job.steps} steps · {job.outcome==='resolved'?'Rider reported resolved':job.outcome==='needs-mechanic'?'Professional assessment requested':'Unconfirmed'}</span></Link></li>)}</ul>
  if (compact) return <details className="mb-3 rounded-[14px] bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 text-[15px] font-medium">Recent diagnostic jobs ({jobs.length})</summary>{list}</details>
  return <section aria-label="Recent diagnostic jobs" className="space-y-2 rounded-[20px] bg-card p-4 shadow-card">
    <h2 className="text-[22px] font-semibold">Recent diagnostic jobs</h2>
    <p className="text-[13px] text-muted-foreground">Saved on this device. Continue or export a previous job.</p>
    {list}
  </section>
}
