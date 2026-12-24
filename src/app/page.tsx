import Link from 'next/link'
import { ArrowRight, Activity, BookOpen, AlertTriangle, CircuitBoard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GroupedList, ListRow } from '@/components/ui/grouped-list'
import { HomeGarage } from '@/components/home/HomeGarage'
import { RecentDiagnosticJobs } from '@/components/RecentDiagnosticJobs'
import { SafeDisclaimer } from '@/components/SafeDisclaimer'
import { getGarageBikeData } from '@/lib/garageBikes.server'

export const revalidate = 3600

const tools = [
  { href: '/dtc', label: 'Look up a fault code', icon: Activity },
  { href: '/bikes', label: 'Bike specs & reference', icon: BookOpen },
  { href: '/roadside', label: 'Roadside check', icon: AlertTriangle },
  { href: '/bikes/honda-cb1000r-sc60/brake-light?mode=explore', label: 'Electrical Fault Lab', icon: CircuitBoard },
]

export default async function Home() {
  const { bikes, universalTreeCount } = await getGarageBikeData()

  return (
    <div className="mx-auto max-w-[1024px] px-4 pb-8 pt-5 sm:px-6 sm:pt-8">
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <section aria-labelledby="home-title" className="overflow-hidden rounded-[20px] bg-card p-5 shadow-card sm:p-8">
            <p className="mb-2 text-[13px] font-medium text-muted-foreground">Motorcycle &amp; scooter diagnostics</p>
            <h1 id="home-title" className="text-[34px] font-semibold leading-[1.07] tracking-[-0.035em] sm:text-[44px]">Find the fault.</h1>
            <p className="mt-2 max-w-[32rem] text-[16px] leading-relaxed text-muted-foreground sm:text-[18px]">
              Narrow down possible causes, one check at a time.
            </p>
            <Button asChild size="lg" className="mt-5 h-14 w-full justify-between px-5">
              <Link href="/diagnose">Start diagnosing <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </section>

          <RecentDiagnosticJobs resume />
          <HomeGarage bikes={bikes} universalTreeCount={universalTreeCount} />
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
            <p className="text-[13px] text-muted-foreground">No account needed. Your garage and diagnostic notes are saved on this device.</p>
            <SafeDisclaimer />
          </footer>
        </div>
      </div>
    </div>
  )
}
