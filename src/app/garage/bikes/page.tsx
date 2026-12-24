import { redirect } from 'next/navigation'
import { getAppAccount } from '@/lib/app-account'
import { getSyncedWorkspace } from '../actions'
import { getGarageBikeData } from '@/lib/garageBikes.server'
import { PrivateGarage } from '../PrivateGarage'
import { BikeManager } from './BikeManager'
import { PageContainer, PageHeader } from '@/components/PageHeader'

export const dynamic = 'force-dynamic'
export default async function GarageBikesPage() {
  const account=await getAppAccount()
  if(!account)redirect('/account?next=/garage/bikes')
  const [workspace,catalogue]=await Promise.all([getSyncedWorkspace(account.userId),getGarageBikeData()])
  return <PrivateGarage ownerId={account.userId} native={account.native}><PageContainer narrow><a href="/garage" className="inline-flex min-h-11 items-center text-link">← Workshop</a><PageHeader title="My garage" subtitle="Your motorcycles, synced privately." />
    {workspace.ok?<BikeManager bikes={workspace.bikes} catalogue={catalogue.bikes} ownerId={account.userId}/>:<p role="alert">{workspace.error}</p>}
  </PageContainer></PrivateGarage>
}
