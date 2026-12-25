import Link from 'next/link'
import { redirect } from 'next/navigation'
import { safeReturnPath } from '@/lib/account'
import { getAppAccount, applicationAccountsAvailable } from '@/lib/app-account'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
import { NativeAccountForm } from './NativeAccountForm'
import { ACCOUNT_UNAVAILABLE } from '@/lib/accountAvailability'
import { AccountForm } from './AccountForm'
import {getErasureIntakeConfig} from '@/lib/gcp/erasure-intake-config'

export const dynamic = 'force-dynamic'

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; manage?: string }> }) {
  if (!applicationAccountsAvailable()) return <div className="mx-auto max-w-[500px] px-4 py-8"><section className="rounded-[20px] bg-card p-5 shadow-card"><h1 className="text-2xl font-semibold">Private workspace</h1><p className="mt-2 text-muted-foreground">{ACCOUNT_UNAVAILABLE}</p><Link className="mt-3 inline-flex min-h-11 items-center text-link" href="/workspace">Open guest workspace</Link></section></div>
  const [account, params] = await Promise.all([getAppAccount(), searchParams])
  const requested=safeReturnPath(params.next??null)
  // Never send a signed-in rider back into login/callback/API routes, including
  // a percent-encoded path. Account settings are an explicit menu destination.
  const path=decodeURIComponent(new URL(requested,'https://local.invalid').pathname)
  const next=/^\/(?:account|auth|api)(?:\/|$)/i.test(path)?'/garage':requested
  if(account && (params.manage!=='1'||params.next!==undefined))redirect(next)
  return <div className="mx-auto max-w-[500px] px-4 py-6 sm:py-12">
    {nativeReferenceEnabled()?<NativeAccountForm erasureEnabled={Boolean(getErasureIntakeConfig())} signedIn={Boolean(account)} emailAddress={account?.email} next={next} registrationEnabled={process.env.CRANKDOC_GCP_REGISTRATION_ENABLED==='true'} providers={[
      ...(process.env.CRANKDOC_GCP_OAUTH_HELPER_ENABLED==='true'&&process.env.CRANKDOC_GCP_GOOGLE_ENABLED==='true'?['google' as const]:[]),
      ...(process.env.CRANKDOC_GCP_OAUTH_HELPER_ENABLED==='true'&&process.env.CRANKDOC_GCP_APPLE_ENABLED==='true'?['apple' as const]:[])
    ]}/>:<AccountForm signedIn={Boolean(account)} emailAddress={account?.email || undefined} next={next} invalidLink={params.error === 'invalid-link'} />}
    <a href="/workspace?guest=1" className="mt-3 flex min-h-11 items-center justify-center text-[15px] text-link">{account ? "View guest records on this device" : "Continue as a guest"}</a>
  </div>
}
