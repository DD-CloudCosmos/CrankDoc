import { redirect } from 'next/navigation'
import { getAppAccount } from '@/lib/app-account'
import { readReferenceOne } from '@/lib/gcp/reference-repository'
import { createServerClient } from '@/lib/supabase/server'
import { loadSyncedDiagnosticJob, exportPriorDiagnosticJob } from '../../actions'
import { PrivateGarage } from '../../PrivateGarage'
import { PageContainer, PageHeader } from '@/components/PageHeader'
import { TreeWalker } from '@/components/TreeWalker'
import { restoreJob } from '@/lib/diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'
import { PriorCase } from './PriorCase'

export const dynamic = 'force-dynamic'
export default async function PrivateJobPage({params}:{params:Promise<{jobId:string}>}) {
  const account=await getAppAccount()
  if(!account)redirect('/account?next=/garage')
  const {jobId}=await params
  const result=await loadSyncedDiagnosticJob(jobId,account.userId)
  if(!result.ok) {
    const archive=await exportPriorDiagnosticJob(jobId,account.userId)
    return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow><h1 className="mb-3 text-2xl font-semibold">{archive.ok?archive.data.record.title:'Case unavailable'}</h1>{archive.ok?<PriorCase job={archive.data}/>:<p role="alert" className="mt-2">{result.error}</p>}<a className="mt-3 inline-flex min-h-11 items-center text-link" href="/garage">Back to workshop</a></PageContainer></PrivateGarage>
  }
  const remote=result.data
  const {data:guide,error}=account.native?{data:await readReferenceOne('diagnostic_trees',{filters:[{column:'id',op:'eq',value:remote.guideId}]}),error:null}:await createServerClient().from('diagnostic_trees').select('*').eq('id',remote.guideId).single()
  const treeData=guide?.tree_data as unknown as DecisionTreeData|undefined
  const restored=treeData&&!error?restoreJob(JSON.stringify(remote.job),treeData):null
  return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow className="py-3 md:py-6">
    <a href="/garage" className="inline-flex min-h-11 items-center text-link">← Workshop</a>
    <PageHeader eyebrow={remote.bikeName||'General troubleshooting'} title={remote.title} className="mb-3 [&_h1]:text-[26px]"/>
    {remote.guideScope==='general'&&<p className="mb-3 rounded-xl bg-caution-background px-3 py-2 text-[14px] text-caution-foreground">General troubleshooting, not an exact-model procedure. Confirm components and manufacturer specifications before work.</p>}
    {restored&&treeData ? <TreeWalker key={remote.id} treeData={treeData} treeTitle={remote.title} guideScope={remote.guideScope} bikeName={remote.bikeName||undefined} showTitle={false} remoteJob={{...remote,job:restored}} expectedOwner={account.userId}/> : <PriorCase job={remote}/>}
  </PageContainer></PrivateGarage>
}
