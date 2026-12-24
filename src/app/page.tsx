import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ShieldCheck, Wrench, ClipboardCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'CrankDoc — Guided motorcycle diagnostics',
  description: 'Find the fault one check at a time. Guided motorcycle and scooter diagnostics, model-specific reference where available, and a private workshop workspace.',
}

export default function LandingPage() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-10 pt-3 sm:px-7 sm:pt-6">
      <section aria-labelledby="landing-title" className="relative isolate overflow-hidden rounded-[24px] bg-[#121619] text-[#F5F5F7]">
        {/* Editorial illustration only: never a technical reference image. */}
        <Image src="/images/workshop-hero.webp" alt="" width={1600} height={900} priority sizes="(max-width: 767px) 100vw, 65vw"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[72%_center] opacity-90 md:left-auto md:w-[74%] md:object-center" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#121619] via-[#121619]/95 to-[#121619]/25 md:bg-gradient-to-r md:from-[#121619] md:via-[#121619]/95 md:to-transparent" />
        <div className="relative flex min-h-[530px] max-w-[660px] flex-col justify-end px-6 pb-7 pt-[200px] sm:px-9 sm:pb-10 md:min-h-[470px] md:justify-center md:px-12 md:py-12">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#B8C0C7]">Motorcycle diagnostics</p>
          <h1 id="landing-title" className="max-w-[13ch] text-[clamp(38px,8vw,64px)] md:max-w-none font-semibold leading-[0.99] tracking-[-0.045em]">
            Find the fault.<br /><span className="text-[#C4CBD0]">One check at a time.</span>
          </h1>
          <p className="mt-4 max-w-[360px] text-[16px] leading-relaxed text-[#D0D5D9] sm:text-[18px]">
            Guided checks help you narrow down possible causes, with clear safety guidance along the way.
          </p>
          <div className="mt-6 flex w-full max-w-[380px] flex-col gap-3">
            <Button asChild size="lg" className="h-14 w-full justify-between px-5">
              <Link href="/diagnose">Start a diagnosis <ArrowRight aria-hidden="true" /></Link>
            </Button>
            <Link href="/workspace" className="inline-flex min-h-11 items-center justify-center rounded-full text-[15px] font-medium text-[#E4E7EA] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">Open workspace</Link>
          </div>
          <p className="mt-2 text-center text-[12px] text-[#BBC4CA] md:text-left">No account required to begin.</p>
        </div>
      </section>

      <section aria-labelledby="workflow-title" className="mx-auto mt-8 max-w-[1040px] sm:mt-12">
        <h2 id="workflow-title" className="text-[22px] font-semibold tracking-[-0.02em]">From symptom to next step.</h2>
        <div className="mt-4 divide-y divide-separator sm:grid sm:grid-cols-3 sm:gap-8 sm:divide-y-0">
          {[
            { icon: Wrench, title: 'Choose your bike', copy: 'Find model-specific guidance where available, or start with clearly labelled general checks.' },
            { icon: ShieldCheck, title: 'Work through the checks', copy: 'Answer one question at a time, with visible experience and safety warnings.' },
            { icon: ClipboardCheck, title: 'Record what you find', copy: 'Keep observations and results so you can pick up where you left off.' },
          ].map(({ icon: Icon, title, copy }) => (
            <article key={title} className="flex items-start gap-3 py-4 sm:block sm:py-0">
              <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
              <div><h3 className="text-[16px] font-semibold sm:mt-3">{title}</h3><p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{copy}</p></div>
            </article>
          ))}
        </div>
      </section>
      <footer className="mx-auto mt-6 max-w-[1040px] border-t border-separator pt-4 text-[13px] leading-relaxed text-muted-foreground">
        Diagnostic guidance, not a certified diagnosis. Follow manufacturer procedures and seek qualified help for safety-critical work.
      </footer>
    </div>
  )
}
