import Link from 'next/link'
import { ArrowRight, Activity, BookOpen, AlertTriangle, CircuitBoard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GroupedList, ListRow } from '@/components/ui/grouped-list'
import { HomeGarage } from '@/components/home/HomeGarage'
import { RecentDiagnosticJobs } from '@/components/RecentDiagnosticJobs'
import { SafeDisclaimer } from '@/components/SafeDisclaimer'
import { getGarageBikeData } from '@/lib/garageBikes.server'
import { getAppAccount, applicationAccountsAvailable } from '@/lib/app-account'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const tools = [
  { href: '/dtc', label: 'Look up a fault code', icon: Activity },
  { href: '/bikes', label: 'Bike specs & reference', icon: BookOpen },
  { href: '/roadside', label: 'Roadside check', icon: AlertTriangle },
  { href: '/bikes/honda-cb1000r-sc60/brake-light?mode=explore', label: 'Electrical Fault Lab', icon: CircuitBoard },
]

export default async function Workspace({ searchParams }: {searchParams?: Promise<{start?:string;guest?:string}>} = {}) {
  const [account, params] = await Promise.all([getAppAccount(), searchParams])
  if (params?.start === 'diagnosis') redirect(account ? '/garage/diagnose' : '/diagnose')
  if (account && params?.guest !== '1') redirect('/garage')
  const { bikes, universalTreeCount } = await getGarageBikeData()

  return (
    <div className="mx-auto max-w-[1024px] px-4 pb-8 pt-5 sm:px-6 sm:pt-8">
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <section aria-labelledby="home-title" className="overflow-hidden rounded-[20px] bg-card p-5 shadow-card sm:p-8">
            <p className="mb-2 text-[13px] font-medium text-muted-foreground">Guest workspace · saved on this device</p>
            <h1 id="home-title" className="text-[34px] font-semibold leading-[1.07] tracking-[-0.035em] sm:text-[44px]">What are you working on?</h1>
            <p className="mt-2 max-w-[32rem] text-[16px] leading-relaxed text-muted-foreground sm:text-[18px]">
              Narrow down possible causes, one check at a time.
            </p>
            <Button asChild size="lg" className="mt-5 h-14 w-full justify-between px-5">
              <Link href="/diagnose">Start diagnosing <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </section>

          <RecentDiagnosticJobs resume />
          {(account||applicationAccountsAvailable())&&<div className="flex items-center justify-between gap-3 rounded-[14px] border border-separator p-3">
            <div className="min-w-0"><p className="text-[15px] font-medium">{account ? "Return to your private workspace" : "Use an account"}</p><p className="text-[13px] text-muted-foreground">{account ? "Guest records stay on this device." : "Keep a private garage and diagnostics across devices."}</p></div>
            <Link href={account ? "/garage" : "/account"} prefetch={false} className="inline-flex min-h-11 shrink-0 items-center text-[15px] font-medium text-link">{account ? "Workshop" : "Sign in"}</Link>
          </div>}
          <div id="guest-garage" className="scroll-mt-20"><HomeGarage bikes={bikes} universalTreeCount={universalTreeCount} /></div>
        </div>

        <div className="min-w-0 space-y-5">
          <section aria-labelledby="tools-title">
            <h2 id="tools-title" className="mb-2 text-[20px] font-semibold tracking-[-0.02em]">Workshop tools</h2>
            <GroupedList>
              {tools.map(({ href, label, icon: Icon }) => (
                <ListRow key={href} href={href} label={label}
                  leading={<Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />}
                  className="min-h-[52px]" />
              ))}
            </GroupedList>
          </section>

          <footer className="space-y-2 border-t border-separator pt-3">
            <p className="text-[13px] text-muted-foreground">In guest mode, your garage and diagnostic notes are saved on this device. <Link href="/guest-transfer" className="font-medium text-link">Back up or move guest records</Link>.</p>
            <SafeDisclaimer />
          </footer>
        </div>
      </div>
    </div>
  )
}
