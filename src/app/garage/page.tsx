import { redirect } from 'next/navigation'
import { getAppAccount } from '@/lib/app-account'
import { getSyncedWorkspace } from '@/app/garage/actions'
import { WorkspaceView } from '@/components/workspace/WorkspaceView'
import { PrivateGarage } from './PrivateGarage'

export const dynamic = 'force-dynamic'
export default async function GaragePage() {
  const account = await getAppAccount()
  if (!account) redirect('/account?next=/garage')
  const workspace = await getSyncedWorkspace(account.userId)
  return <PrivateGarage ownerId={account.userId} native={account.native}>{workspace.ok ? <WorkspaceView bikes={workspace.bikes} jobs={workspace.jobs} /> : <div className="mx-auto max-w-[640px] p-5"><h1 className="text-2xl font-semibold">Workshop unavailable</h1><p role="alert" className="mt-2 text-muted-foreground">{workspace.error}</p><a href="/garage" className="mt-3 inline-flex min-h-11 items-center text-link">Try again</a></div>}</PrivateGarage>
}
