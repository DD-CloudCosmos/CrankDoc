/* eslint-disable @next/next/no-html-link-for-pages -- private routes deliberately use full-document navigation, not a cached app-router transition. */
'use client'
import { Button } from '@/components/ui/button'
import type { DiagnosticArchive, SyncedDiagnosticJob } from '@/lib/syncedGarage'
export function PriorCase({job}:{job:DiagnosticArchive|SyncedDiagnosticJob}) {
  function download() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(job,null,2)],{type:'application/json'}))
    const anchor=document.createElement('a');anchor.href=url;anchor.download='crankdoc-prior-case.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <section className="space-y-3 rounded-xl bg-caution-background p-4"><p role="alert">This guide is unavailable or has changed. Your prior work is preserved and will not be overwritten.</p><Button variant="outline" onClick={download}>Download saved case</Button><a className="block min-h-11 py-3 text-link" href="/garage/diagnose">Start a separate diagnosis</a></section>
}
