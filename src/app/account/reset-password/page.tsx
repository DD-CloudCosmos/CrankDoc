import Link from 'next/link'
import { redirect } from 'next/navigation'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
import { getAccount } from '@/lib/account'
import { AccountForm } from '../AccountForm'

export const dynamic = 'force-dynamic'
export default async function ResetPasswordPage() {
  if(nativeReferenceEnabled())redirect('/account')
  const account = await getAccount()
  return <div className="mx-auto max-w-[500px] px-4 py-6 sm:py-12">
    {account ? <AccountForm resetPassword /> : <section className="rounded-[20px] bg-card p-5">
      <h1 className="text-[26px] font-semibold">Reset your password</h1>
      <p role="alert" className="mt-2 text-muted-foreground">This recovery session is missing or expired.</p>
      <Link href="/account?error=invalid-link" className="inline-block min-h-11 py-3 text-link">Request a new recovery link</Link>
    </section>}
  </div>
}
