'use client'

import { usePathname } from 'next/navigation'
import { Navigation } from '@/components/Navigation'

/** Public landing has its own restrained header. Working screens keep the app tabs. */
export function AppFrame({ children, accountsEnabled = true, vinEnabled = true, legalNoticeEnabled = false, termsEnabled = false }: { children: React.ReactNode; accountsEnabled?: boolean; vinEnabled?: boolean; legalNoticeEnabled?: boolean; termsEnabled?: boolean }) {
  const landing = usePathname() === '/'
  const native = process.env.NEXT_PUBLIC_CRANKDOC_HOSTING === 'google'
  const legal=native&&legalNoticeEnabled
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation accountsEnabled={accountsEnabled} vinEnabled={vinEnabled} />
      <main id="main-content" className={landing || legal ? "flex-1" : "flex-1 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0"}>{children}</main>
      {legal && <footer className={landing ? "mx-auto w-full max-w-[1280px] px-5 pb-4 sm:px-7" : "mx-auto w-full max-w-[1024px] px-5 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-4"}><div className="flex flex-wrap gap-x-5 gap-y-1"><a href="/privacy" className="inline-flex min-h-11 items-center text-[14px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:underline">Legal &amp; privacy</a>{termsEnabled&&<a href="/terms" className="inline-flex min-h-11 items-center text-[14px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:underline">Terms of use</a>}</div></footer>}
    </div>
  )
}
