import Link from 'next/link'
import { getAccount, safeReturnPath } from '@/lib/account'
import { accountsAvailable, ACCOUNT_UNAVAILABLE } from '@/lib/accountAvailability'
import { AccountForm } from './AccountForm'

export const dynamic = 'force-dynamic'

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (!accountsAvailable()) return <div className="mx-auto max-w-[500px] px-4 py-8"><section className="rounded-[20px] bg-card p-5 shadow-card"><h1 className="text-2xl font-semibold">Private workspace</h1><p className="mt-2 text-muted-foreground">{ACCOUNT_UNAVAILABLE}</p><Link className="mt-3 inline-flex min-h-11 items-center text-link" href="/workspace">Open guest workspace</Link></section></div>
  const [account, params] = await Promise.all([getAccount(), searchParams])
  return <div className="mx-auto max-w-[500px] px-4 py-6 sm:py-12">
    <AccountForm signedIn={Boolean(account)} emailAddress={account?.email || undefined} next={safeReturnPath(params.next ?? null)} invalidLink={params.error === 'invalid-link'} />
    <a href="/workspace?guest=1" className="mt-3 flex min-h-11 items-center justify-center text-[15px] text-link">{account ? "View guest records on this device" : "Continue as a guest"}</a>
  </div>
}
